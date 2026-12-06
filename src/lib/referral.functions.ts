import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export type ReferralDashboardSnapshot = {
  referralCode: string | null;
  friends: Array<{
    id: string;
    username: string;
    joinedAt: string;
    volume: number;
    commission: number;
    status: "ATIVO" | "PENDENTE";
  }>;
  claimable: number;
  claimedTotal: number;
};

export const loadReferralDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ReferralDashboardSnapshot> => {
    const { supabase, userId } = context;
    const { data: rows, error } = await supabase.rpc(
      "get_referral_dashboard_for_current_user",
    );
    if (error) {
      console.error("[referrals] dashboard load failed", error);
      throw new Error("Não foi possível carregar seus referrals.");
    }

    const { data: rewards, error: rewardsError } = await supabase
      .from("referral_rewards")
      .select("amount,status")
      .eq("referrer_id", userId)
      .limit(1000);
    if (rewardsError) {
      console.error("[referrals] rewards load failed", rewardsError);
      throw new Error("Não foi possível carregar suas recompensas.");
    }

    const list = Array.isArray(rows) ? rows : [];
    const rewardList = rewards ?? [];
    return {
      referralCode: list.find((row) => row.referral_code)?.referral_code ?? null,
      friends: list
        .filter((row) => row.referred_user_id)
        .map((row) => ({
          id: String(row.referred_user_id),
          username: String(row.username || "Usuário"),
          joinedAt: String(row.joined_at),
          volume: num(row.volume),
          commission: num(row.commission),
          status: row.status === "ATIVO" ? "ATIVO" : "PENDENTE",
        })),
      claimable: Number(
        rewardList
          .filter((reward) => reward.status === "PENDING")
          .reduce((total, reward) => total + num(reward.amount), 0)
          .toFixed(2),
      ),
      claimedTotal: Number(
        rewardList
          .filter((reward) => reward.status === "CLAIMED")
          .reduce((total, reward) => total + num(reward.amount), 0)
          .toFixed(2),
      ),
    };
  });

export const saveReferralCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { code: string }) => ({
    code: String(input?.code ?? "").trim().toLowerCase(),
  }))
  .handler(
    async ({ data, context }): Promise<
      { ok: true; code: string } | { ok: false; error: string }
    > => {
      if (!/^[a-z0-9_]{3,20}$/.test(data.code)) {
        return {
          ok: false,
          error: "Use de 3 a 20 letras, números ou sublinhado (_).",
        };
      }
      const { data: code, error } = await context.supabase.rpc(
        "ensure_referral_code_for_current_user",
        { p_code: data.code },
      );
      if (error) {
        const message = error.message.toLowerCase();
        if (message.includes("referral_code_taken")) {
          return {
            ok: false,
            error: "Esse nome de referral já está em uso. Escolha outro.",
          };
        }
        if (message.includes("invalid_referral_code")) {
          return {
            ok: false,
            error: "O nome de referral não atende ao formato permitido.",
          };
        }
        console.error("[referrals] referral code save failed", error);
        return {
          ok: false,
          error: "Não foi possível salvar seu nome de referral.",
        };
      }
      return { ok: true, code: String(code) };
    },
  );

export const claimReferralRewards = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<
      { ok: true; amount: number } | { ok: false; error: string }
    > => {
      const { data, error } = await context.supabase.rpc(
        "claim_referral_rewards_for_current_user",
      );
      if (error) {
        console.error("[referrals] reward claim failed", error);
        return {
          ok: false,
          error: "Não foi possível resgatar suas recompensas.",
        };
      }
      return { ok: true, amount: num(data) };
    },
  );

export type PublicLeaderboardEntry = {
  id: string;
  username: string;
  accentColor: string;
  netProfit: number;
  winRatePct: number;
  tradesCount: number;
};

export const loadPublicLeaderboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { currency: string }) => ({
    currency: input?.currency === "FAKEBUX" ? "FAKEBUX" : "ICEBUX",
  }))
  .handler(async ({ data, context }): Promise<PublicLeaderboardEntry[]> => {
    const { data: rows, error } = await context.supabase.rpc(
      "get_public_leaderboard",
      { p_currency: data.currency },
    );
    if (error) {
      console.error("[leaderboard] load failed", error);
      throw new Error("Não foi possível carregar o ranking.");
    }
    return (Array.isArray(rows) ? rows : []).map((row) => ({
      id: String(row.user_id),
      username: String(row.username || "Usuário"),
      accentColor: String(row.avatar_color || "#38BDF8"),
      netProfit: num(row.net_profit),
      winRatePct: num(row.win_rate),
      tradesCount: num(row.trades_count),
    }));
  });
