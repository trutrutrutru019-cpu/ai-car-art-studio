import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type RobloxUser = {
  id: number;
  name: string;
  description: string;
  isBanned: boolean;
  avatarUrl?: string;
};

const ROBLOX_USERNAME = /^[A-Za-z0-9_]{3,20}$/;
const VERIFICATION_WORDS = [
  "amber",
  "anchor",
  "apple",
  "arrow",
  "atlas",
  "autumn",
  "badge",
  "bamboo",
  "beacon",
  "berry",
  "birch",
  "bison",
  "blue",
  "bloom",
  "breeze",
  "brook",
  "cactus",
  "candle",
  "canyon",
  "cedar",
  "cinder",
  "circle",
  "cobalt",
  "comet",
  "coral",
  "cosmic",
  "crystal",
  "daisy",
  "delta",
  "dolphin",
  "dream",
  "ember",
  "falcon",
  "fern",
  "field",
  "finch",
  "frost",
  "galaxy",
  "garden",
  "glacier",
  "golden",
  "granite",
  "harbor",
  "hazel",
  "honey",
  "indigo",
  "island",
  "ivory",
  "jasmine",
  "jungle",
  "juniper",
  "kettle",
  "lagoon",
  "lantern",
  "lemon",
  "lilac",
  "lotus",
  "marble",
  "maple",
  "meadow",
  "melon",
  "meteor",
  "midnight",
  "mint",
  "mosaic",
  "mountain",
  "nectar",
  "nickel",
  "ocean",
  "olive",
  "onyx",
  "orbit",
  "orchid",
  "otter",
  "panda",
  "pebble",
  "pepper",
  "petal",
  "phoenix",
  "planet",
  "plum",
  "pocket",
  "prairie",
  "quartz",
  "rabbit",
  "raven",
  "river",
  "rocket",
  "saffron",
  "sailor",
  "sapphire",
  "scarlet",
  "shadow",
  "silver",
  "spruce",
  "star",
  "stone",
  "summer",
  "sunbeam",
  "sunset",
  "tiger",
  "timber",
  "tulip",
  "velvet",
  "violet",
  "walnut",
  "willow",
  "winter",
  "yellow",
  "zephyr",
  "zinnia",
  "acorn",
  "basil",
  "boulder",
  "butter",
  "clover",
  "copper",
  "cotton",
  "feather",
  "flame",
  "forest",
  "marigold",
  "morning",
  "poppy",
  "seashell",
  "snowfall",
  "spark",
  "thunder",
];

const ROBLOX_API_TIMEOUT_MS = 8_000;
const ROBLOX_API_RETRIES = 2;
const VERIFICATION_SESSION_MS = 5 * 60 * 1_000;
const VERIFICATION_CHALLENGE_KEY = "roblox_verification_challenge";

type VerificationChallenge = {
  username: string;
  phrase: string;
  expiresAt: number;
  signature: string;
};

async function fetchRobloxJson<T>(url: string, init?: RequestInit): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= ROBLOX_API_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ROBLOX_API_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          Accept: "application/json",
          ...(init?.headers ?? {}),
        },
        signal: controller.signal,
        cache: "no-store",
      });

      if (response.ok) return (await response.json()) as T;

      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === ROBLOX_API_RETRIES) {
        throw new Error(`Roblox API returned ${response.status}`);
      }

      const retryAfter = Number(response.headers.get("retry-after"));
      const delayMs = Number.isFinite(retryAfter)
        ? Math.min(Math.max(retryAfter * 1_000, 250), 2_000)
        : 250 * 2 ** attempt;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    } catch (error) {
      lastError = error;
      if (attempt === ROBLOX_API_RETRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
    } finally {
      clearTimeout(timeout);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Roblox API request failed");
}

async function resolveRobloxUser(
  username: string,
  options: { includeAvatar?: boolean } = {},
): Promise<RobloxUser | null> {
  const lookup = await fetchRobloxJson<{
    data?: Array<{ id: number; name: string; requestedUsername?: string }>;
  }>("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
  });
  const normalizedUsername = username.toLowerCase();
  const match = lookup.data?.find(
    (user) =>
      user.name.toLowerCase() === normalizedUsername ||
      user.requestedUsername?.toLowerCase() === normalizedUsername,
  );
  if (!match) return null;

  const profile = await fetchRobloxJson<{
    id: number;
    name: string;
    description?: string;
    isBanned?: boolean;
  }>(`https://users.roblox.com/v1/users/${match.id}`);
  let avatarUrl: string | undefined;
  if (options.includeAvatar) {
    try {
      const avatar = await fetchRobloxJson<{
        data?: Array<{ imageUrl?: string; state?: string }>;
      }>(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${profile.id}&size=150x150&format=Png&isCircular=true`,
      );
      avatarUrl = avatar.data?.[0]?.imageUrl;
    } catch {
      // A falha na miniatura não impede a verificação da bio pública.
    }
  }
  return {
    id: profile.id,
    name: profile.name,
    description: profile.description ?? "",
    isBanned: profile.isBanned === true,
    ...(avatarUrl ? { avatarUrl } : {}),
  };
}

function randomVerificationPhrase(): string {
  const values = new Uint32Array(8);
  globalThis.crypto.getRandomValues(values);
  const words = Array.from(
    values,
    (value) => VERIFICATION_WORDS[Math.floor((value / 0x1_0000_0000) * VERIFICATION_WORDS.length)],
  );
  return `iceoption ${words.join(" ")}`;
}

function verificationSecret(): string {
  const secret =
    process.env["SUPABASE_SERVICE_ROLE_KEY"] ??
    process.env["SUPABASE_SECRET_KEY"] ??
    process.env["SUPABASE_KEY"];
  if (!secret) throw new Error("Segredo de verificação não configurado no servidor.");
  return secret;
}

async function signVerificationValue(value: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(verificationSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

async function challengeSignature(
  userId: string,
  username: string,
  phrase: string,
  expiresAt: number,
): Promise<string> {
  return signVerificationValue(
    `challenge:${userId}:${username.toLowerCase()}:${phrase}:${expiresAt}`,
  );
}

async function isValidChallenge(userId: string, challenge: unknown): Promise<boolean> {
  if (!challenge || typeof challenge !== "object") return false;
  const value = challenge as Partial<VerificationChallenge>;
  if (
    typeof value.username !== "string" ||
    typeof value.phrase !== "string" ||
    typeof value.expiresAt !== "number" ||
    typeof value.signature !== "string" ||
    value.expiresAt <= Date.now()
  ) {
    return false;
  }
  return (
    value.signature ===
    (await challengeSignature(userId, value.username, value.phrase, value.expiresAt))
  );
}

async function updateUserMetadata(userId: string, userMetadata: Record<string, unknown>) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin.auth.admin.updateUserById(userId, { user_metadata: userMetadata });
}

async function verificationToken(userId: string, profile: RobloxUser): Promise<string> {
  const payload = `${userId}:${profile.id}:${profile.name.toLowerCase()}`;
  return `${payload}:${await signVerificationValue(`verified:${payload}`)}`;
}

export async function isValidRobloxVerificationToken(
  userId: string,
  token: unknown,
): Promise<boolean> {
  if (typeof token !== "string") return false;
  const parts = token.split(":");
  if (parts.length !== 4 || parts[0] !== userId) return false;
  const payload = parts.slice(0, 3).join(":");
  return parts[3] === (await signVerificationValue(`verified:${payload}`));
}

function cleanUsername(value: unknown): string {
  return String(value ?? "").trim();
}

function normalizePublicText(value: string): string {
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("en-US");
}

export const validateRobloxSignup = createServerFn({ method: "POST" })
  .inputValidator((input: { username: string }) => ({
    username: cleanUsername(input?.username).slice(0, 32),
  }))
  .handler(async ({ data }) => {
    if (!ROBLOX_USERNAME.test(data.username)) {
      return { ok: false as const, error: "Nome de usuário Roblox inválido." };
    }

    return { ok: true as const, username: data.username };
  });

export const getRobloxVerificationChallenge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: authResult, error: authError } = await context.supabase.auth.getUser();
    if (authError || !authResult.user)
      throw new Error("Não foi possível carregar a conta autenticada.");

    const metadata = authResult.user.user_metadata ?? {};
    if (await isValidRobloxVerificationToken(context.userId, metadata["roblox_verified_token"])) {
      return { verified: true as const, phrase: "", username: "" };
    }

    let username = cleanUsername(authResult.user.user_metadata?.["roblox_username"]);
    if (!ROBLOX_USERNAME.test(username)) {
      const { data: profile } = await context.supabase
        .from("profiles")
        .select("roblox_username")
        .eq("user_id", context.userId)
        .maybeSingle();
      username = cleanUsername(profile?.roblox_username);
    }
    if (!ROBLOX_USERNAME.test(username)) {
      throw new Error("Esta conta não tem um usuário Roblox válido vinculado.");
    }

    let challenge: VerificationChallenge;
    const storedChallenge = metadata[VERIFICATION_CHALLENGE_KEY];
    if (
      (await isValidChallenge(context.userId, storedChallenge)) &&
      (storedChallenge as VerificationChallenge).username.toLowerCase() === username.toLowerCase()
    ) {
      challenge = storedChallenge as VerificationChallenge;
    } else {
      const phrase = randomVerificationPhrase();
      const expiresAt = Date.now() + VERIFICATION_SESSION_MS;
      challenge = {
        username,
        phrase,
        expiresAt,
        signature: await challengeSignature(context.userId, username, phrase, expiresAt),
      };
      const { error } = await updateUserMetadata(context.userId, {
        ...metadata,
        [VERIFICATION_CHALLENGE_KEY]: challenge,
      });
      if (error) throw new Error("Não foi possível iniciar a sessão de verificação.");
    }

    let avatarUrl: string | undefined;
    try {
      avatarUrl = (await resolveRobloxUser(username, { includeAvatar: true }))?.avatarUrl;
    } catch {
      // A consulta opcional do avatar não pode bloquear a tela de verificação.
    }

    return {
      verified: false as const,
      phrase: challenge.phrase,
      username,
      expiresAt: challenge.expiresAt,
      ...(avatarUrl ? { avatarUrl } : {}),
    };
  });

export const verifyRobloxAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: authResult, error: authError } = await context.supabase.auth.getUser();
    if (authError || !authResult.user) {
      return { ok: false as const, error: "Não foi possível confirmar sua sessão." };
    }

    const metadata = authResult.user.user_metadata ?? {};
    if (await isValidRobloxVerificationToken(context.userId, metadata["roblox_verified_token"])) {
      return { ok: true as const };
    }

    const challenge = metadata[VERIFICATION_CHALLENGE_KEY];
    if (!(await isValidChallenge(context.userId, challenge))) {
      return { ok: false as const, error: "Essa frase expirou. Gere uma nova e tente novamente." };
    }
    const username = challenge.username;

    let robloxUser: RobloxUser | null;
    try {
      robloxUser = await resolveRobloxUser(username);
    } catch {
      return {
        ok: false as const,
        error: "Não deu certo agora. Tente novamente em alguns segundos.",
      };
    }
    if (!robloxUser || robloxUser.isBanned) {
      return {
        ok: false as const,
        error: "Não deu certo agora. Confira o usuário e tente novamente.",
      };
    }

    if (
      !normalizePublicText(robloxUser.description).includes(normalizePublicText(challenge.phrase))
    ) {
      return {
        ok: false as const,
        error: "Ainda não deu certo. Confira a frase e tente novamente.",
      };
    }

    const { [VERIFICATION_CHALLENGE_KEY]: _expiredChallenge, ...metadataWithoutChallenge } =
      metadata;
    const { error } = await updateUserMetadata(context.userId, {
      ...metadataWithoutChallenge,
      roblox_verified_token: await verificationToken(context.userId, robloxUser),
    });
    if (error) {
      return { ok: false as const, error: "Não deu certo agora. Tente novamente." };
    }
    return { ok: true as const };
  });
