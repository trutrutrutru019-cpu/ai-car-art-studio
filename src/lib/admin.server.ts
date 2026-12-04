// Server-only helpers for the secret admin panel.
// Files matching **/*.server.* are blocked from client bundles by the build.

const TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes of activity per sign-in
const ADMIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_MAX_FAILURES = 5;

type FailureBucket = { count: number; firstFailureAt: number; blockedUntil: number };
const failedAdminAttempts = new Map<string, FailureBucket>();

function encodeHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function decodeHex(value: string): Uint8Array | null {
  if (!/^[0-9a-f]*$/.test(value) || value.length % 2 !== 0) return null;
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hmacHex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return encodeHex(new Uint8Array(sig));
}

/** Constant-time string comparison so wrong guesses give no timing hint. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readEnv(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value : "";
}

export type AdminSecretState = {
  panelKey: boolean;
  password: boolean;
  pin: boolean;
  sessionSecret: boolean;
};

/** Tells the panel whether the credentials exist, without ever exposing them. */
export function readAdminSecretState(): AdminSecretState {
  return {
    panelKey: readEnv("ADMIN_PANEL_KEY").length > 0,
    password: readEnv("ADMIN_PASSWORD").length > 0,
    pin: readEnv("ADMIN_PIN").length > 0,
    sessionSecret: readEnv("ADMIN_SESSION_SECRET").length > 0,
  };
}

/**
 * Checks the secret address key + password + PIN entirely on the server.
 * Fails closed: if any credential is missing, nobody gets in.
 */
export async function checkAdminCredentials(
  input: {
    key: string;
    password: string;
    pin: string;
  },
  rateLimitKey = "unknown",
): Promise<boolean> {
  const now = Date.now();
  for (const [key, bucket] of failedAdminAttempts) {
    if (bucket.blockedUntil <= now && now - bucket.firstFailureAt > ADMIN_FAILURE_WINDOW_MS) {
      failedAdminAttempts.delete(key);
    }
  }

  const existing = failedAdminAttempts.get(rateLimitKey);
  if (existing && existing.blockedUntil > now) return false;

  const key = readEnv("ADMIN_PANEL_KEY");
  const password = readEnv("ADMIN_PASSWORD");
  const pin = readEnv("ADMIN_PIN");
  if (!key || !password || !pin) return false;

  const okKey = timingSafeEqual(key, String(input.key ?? ""));
  const okPassword = timingSafeEqual(password, String(input.password ?? ""));
  const okPin = timingSafeEqual(pin, String(input.pin ?? ""));
  if (okKey && okPassword && okPin) {
    failedAdminAttempts.delete(rateLimitKey);
    return true;
  }

  const bucket =
    existing && now - existing.firstFailureAt <= ADMIN_FAILURE_WINDOW_MS
      ? existing
      : { count: 0, firstFailureAt: now, blockedUntil: 0 };
  bucket.count += 1;
  if (bucket.count >= ADMIN_MAX_FAILURES) bucket.blockedUntil = now + ADMIN_FAILURE_WINDOW_MS;
  failedAdminAttempts.set(rateLimitKey, bucket);
  return false;
}

/** Stateless signed session: "<expiry>.<hmac>". */
export async function issueAdminToken(): Promise<string> {
  const secret = readEnv("ADMIN_SESSION_SECRET");
  if (!secret) throw new Error("Painel indisponível: chave de sessão ausente.");
  const expiry = Date.now() + TOKEN_TTL_MS;
  const signature = await hmacHex(secret, String(expiry));
  return `${expiry}.${signature}`;
}

export async function assertAdminToken(token: string): Promise<void> {
  const secret = readEnv("ADMIN_SESSION_SECRET");
  if (!secret) throw new Error("Painel indisponível: chave de sessão ausente.");

  const raw = String(token ?? "");
  const dot = raw.indexOf(".");
  if (dot <= 0) throw new Error("Sessão do painel inválida.");
  const expiryRaw = raw.slice(0, dot);
  const signature = raw.slice(dot + 1);

  const expiry = Number(expiryRaw);
  if (!Number.isFinite(expiry) || expiry < Date.now()) {
    throw new Error("Sessão do painel expirada. Entre de novo.");
  }

  const expected = await hmacHex(secret, expiryRaw);
  const provided = decodeHex(signature);
  if (!provided || !timingSafeEqual(expected, signature)) {
    throw new Error("Sessão do painel inválida.");
  }
}
