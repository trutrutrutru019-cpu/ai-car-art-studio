import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type RobloxUser = {
  id: number;
  name: string;
  description: string;
  isBanned: boolean;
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

async function resolveRobloxUser(username: string): Promise<RobloxUser | null> {
  const lookupResponse = await fetch("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!lookupResponse.ok) throw new Error("Roblox username lookup failed");

  const lookup = (await lookupResponse.json()) as {
    data?: Array<{ id: number; name: string; requestedUsername: string }>;
  };
  const match = lookup.data?.find((user) => user.name.toLowerCase() === username.toLowerCase());
  if (!match) return null;

  const profileResponse = await fetch(`https://users.roblox.com/v1/users/${match.id}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!profileResponse.ok) throw new Error("Roblox profile lookup failed");

  const profile = (await profileResponse.json()) as {
    id: number;
    name: string;
    description?: string;
    isBanned?: boolean;
  };
  return {
    id: profile.id,
    name: profile.name,
    description: profile.description ?? "",
    isBanned: profile.isBanned === true,
  };
}

function randomVerificationPhrase(): string {
  const values = new Uint32Array(3);
  globalThis.crypto.getRandomValues(values);
  const words = Array.from(
    values,
    (value) => VERIFICATION_WORDS[Math.floor((value / 0x1_0000_0000) * VERIFICATION_WORDS.length)],
  );
  return `iceoption ${words.join(" ")}`;
}

function cleanUsername(value: unknown): string {
  return String(value ?? "").trim();
}

export const validateRobloxSignup = createServerFn({ method: "POST" })
  .inputValidator((input: { username: string }) => ({
    username: cleanUsername(input?.username).slice(0, 32),
  }))
  .handler(async ({ data }) => {
    if (!ROBLOX_USERNAME.test(data.username)) {
      return { ok: false as const, error: "Nome de usuário Roblox inválido." };
    }

    try {
      const robloxUser = await resolveRobloxUser(data.username);
      if (!robloxUser || robloxUser.isBanned) {
        return {
          ok: false as const,
          error: "Não encontrei uma conta Roblox ativa com esse nome.",
        };
      }

      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const escapedName = robloxUser.name
        .replaceAll("\\", "\\\\")
        .replaceAll("%", "\\%")
        .replaceAll("_", "\\_");
      const { data: existing, error } = await supabaseAdmin
        .from("profiles")
        .select("user_id")
        .ilike("roblox_username", escapedName)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (existing) {
        return {
          ok: false as const,
          error: "Esse usuário Roblox já está vinculado a outra conta da plataforma.",
        };
      }

      return { ok: true as const, username: robloxUser.name };
    } catch {
      return {
        ok: false as const,
        error: "Não foi possível confirmar o usuário no Roblox agora. Tente novamente.",
      };
    }
  });

export const getRobloxVerificationChallenge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: authResult, error: authError } = await supabaseAdmin.auth.admin.getUserById(
      context.userId,
    );
    if (authError || !authResult.user) throw new Error("Não foi possível carregar a conta.");

    const metadata = authResult.user.app_metadata ?? {};
    if (metadata["roblox_verified"] === true) {
      return { verified: true as const, phrase: "", username: "" };
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("roblox_username")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (profileError) throw new Error("Não foi possível carregar o usuário Roblox.");
    const username = cleanUsername(
      profile?.roblox_username ?? authResult.user.user_metadata?.["roblox_username"],
    );
    if (!ROBLOX_USERNAME.test(username)) {
      throw new Error("Esta conta não tem um usuário Roblox válido vinculado.");
    }

    let phrase =
      typeof metadata["roblox_verification_phrase"] === "string"
        ? metadata["roblox_verification_phrase"]
        : "";
    if (!phrase.startsWith("iceoption ")) {
      phrase = randomVerificationPhrase();
      const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
        app_metadata: { ...metadata, roblox_verification_phrase: phrase },
      });
      if (error) throw new Error("Não foi possível criar a frase de verificação.");
    }

    return { verified: false as const, phrase, username };
  });

export const verifyRobloxAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: authResult, error: authError } = await supabaseAdmin.auth.admin.getUserById(
      context.userId,
    );
    if (authError || !authResult.user) {
      return { ok: false as const, error: "Não foi possível confirmar sua sessão." };
    }

    const metadata = authResult.user.app_metadata ?? {};
    if (metadata["roblox_verified"] === true) return { ok: true as const };

    const phrase =
      typeof metadata["roblox_verification_phrase"] === "string"
        ? metadata["roblox_verification_phrase"]
        : "";
    if (!phrase.startsWith("iceoption ")) {
      return { ok: false as const, error: "Gere sua frase de verificação antes de continuar." };
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("roblox_username")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (profileError) {
      return { ok: false as const, error: "Não foi possível ler o perfil Roblox agora." };
    }
    const username = cleanUsername(
      profile?.roblox_username ?? authResult.user.user_metadata?.["roblox_username"],
    );

    try {
      const robloxUser = await resolveRobloxUser(username);
      if (!robloxUser || robloxUser.isBanned) {
        return { ok: false as const, error: "Não encontrei uma conta Roblox ativa com esse nome." };
      }
      if (!robloxUser.description.includes(phrase)) {
        return {
          ok: false as const,
          error:
            "A frase ainda não aparece na bio pública. Salve a bio no Roblox e tente novamente.",
        };
      }

      const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
        app_metadata: {
          ...metadata,
          roblox_verified: true,
          roblox_profile_id: robloxUser.id,
          roblox_verified_username: robloxUser.name,
          roblox_verified_at: new Date().toISOString(),
          roblox_verification_phrase: null,
        },
      });
      if (error) throw error;
      return { ok: true as const };
    } catch {
      return {
        ok: false as const,
        error: "Não foi possível consultar a bio pública do Roblox agora. Tente novamente.",
      };
    }
  });
