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

type ChallengeRow = {
  id: string;
  user_id: string;
  roblox_username: string;
  phrase: string;
  expires_at: string;
  consumed_at?: string | null;
};

type ChallengeQuery<T> = {
  update(values: Record<string, unknown>): ChallengeQuery<T>;
  select(columns: string): ChallengeQuery<T>;
  eq(column: string, value: string): ChallengeQuery<T>;
  is(column: string, value: null): ChallengeQuery<T>;
  gt(column: string, value: string): ChallengeQuery<T>;
  single(): Promise<{ data: T | null; error: Error | null }>;
  maybeSingle(): Promise<{ data: T | null; error: Error | null }>;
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

async function getSupabaseAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function getChallengeTable(): Promise<ChallengeQuery<ChallengeRow>> {
  const supabaseAdmin = await getSupabaseAdmin();
  return (
    supabaseAdmin as unknown as {
      from(table: string): ChallengeQuery<ChallengeRow>;
    }
  ).from("roblox_verification_challenges");
}

async function updateUserMetadata(userId: string, userMetadata: Record<string, unknown>) {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    return await supabaseAdmin.auth.admin.updateUserById(userId, { user_metadata: userMetadata });
  } catch (error) {
    return {
      data: { user: null },
      error: error instanceof Error ? error : new Error("Supabase admin unavailable"),
    };
  }
}

async function consumeRobloxChallenge(userId: string, challengeId: string) {
  const now = new Date().toISOString();
  const challengeTable = await getChallengeTable();
  const { data, error } = await challengeTable
    .update({ consumed_at: now })
    .eq("id", challengeId)
    .eq("user_id", userId)
    .is("consumed_at", null)
    .gt("expires_at", now)
    .select("id")
    .maybeSingle();
  return { data, error };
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

    const phrase = randomVerificationPhrase();
    const expiresAt = new Date(Date.now() + VERIFICATION_SESSION_MS).toISOString();
    const supabaseAdmin = await getSupabaseAdmin();
    const { data: storedChallenge, error: challengeError } = await supabaseAdmin.rpc(
      "create_roblox_verification_challenge",
      {
        p_user_id: context.userId,
        p_roblox_username: username,
        p_phrase: phrase,
        p_expires_at: expiresAt,
      },
    );
    const challenge = Array.isArray(storedChallenge) ? storedChallenge[0] : storedChallenge;
    if (challengeError || !challenge) {
      console.error("[roblox] challenge creation failed", challengeError);
      throw new Error("Não foi possível iniciar a sessão de verificação.");
    }

    let avatarUrl: string | undefined;
    try {
      avatarUrl = (await resolveRobloxUser(username, { includeAvatar: true }))?.avatarUrl;
    } catch {
      // A consulta opcional do avatar não pode bloquear a tela de verificação.
    }

    return {
      verified: false as const,
      challengeId: challenge.id,
      phrase: challenge.phrase,
      username: challenge.roblox_username,
      expiresAt: new Date(challenge.expires_at).getTime(),
      ...(avatarUrl ? { avatarUrl } : {}),
    };
  });

export const verifyRobloxAccount = createServerFn({ method: "POST" })
  .inputValidator((input: { challengeId: string }) => ({
    challengeId: String(input?.challengeId ?? "").trim(),
  }))
  .middleware([requireSupabaseAuth])
  .handler(async ({ context, data }) => {
    const { data: authResult, error: authError } = await context.supabase.auth.getUser();
    if (authError || !authResult.user) {
      return { ok: false as const, error: "Não foi possível confirmar sua sessão." };
    }

    const metadata = authResult.user.user_metadata ?? {};
    if (await isValidRobloxVerificationToken(context.userId, metadata["roblox_verified_token"])) {
      return { ok: true as const };
    }

    if (!/^[0-9a-f-]{36}$/i.test(data.challengeId)) {
      return { ok: false as const, error: "Essa frase expirou. Gere uma nova e tente novamente." };
    }

    const challengeTable = await getChallengeTable();
    const { data: challenge, error: challengeError } = await challengeTable
      .select("id,user_id,roblox_username,phrase,expires_at,consumed_at")
      .eq("id", data.challengeId)
      .eq("user_id", context.userId)
      .is("consumed_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (challengeError || !challenge) {
      return { ok: false as const, error: "Essa frase expirou. Gere uma nova e tente novamente." };
    }
    const username = challenge.roblox_username;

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

    const { data: consumed, error: consumeError } = await consumeRobloxChallenge(
      context.userId,
      data.challengeId,
    );
    if (consumeError || !consumed) {
      return { ok: false as const, error: "Essa frase já expirou ou já foi usada." };
    }

    let { error } = await updateUserMetadata(context.userId, {
      roblox_verified_token: await verificationToken(context.userId, robloxUser),
    });
    if (error) {
      const fallback = await context.supabase.auth.updateUser({
        data: {
          roblox_verified_token: await verificationToken(context.userId, robloxUser),
        },
      });
      error = fallback.error;
    }
    if (error) {
      return { ok: false as const, error: "Não deu certo agora. Tente novamente." };
    }
    return { ok: true as const };
  });
