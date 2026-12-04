// Server functions for the secret admin panel.
// The gate is: secret address key + password + PIN, all verified on the server.
// The panel never changes round results — it only reads data and reviews requests.

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import {
  assertAdminToken,
  checkAdminCredentials,
  issueAdminToken,
  readAdminSecretState,
} from "./admin.server";

export type AdminSecretStatus = {
  ready: boolean;
  missing: string[];
};

export const adminSecretStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminSecretStatus> => {
    const state = readAdminSecretState();
    const missing: string[] = [];
    if (!state.panelKey) missing.push("ADMIN_PANEL_KEY");
    if (!state.password) missing.push("ADMIN_PASSWORD");
    if (!state.pin) missing.push("ADMIN_PIN");
    if (!state.sessionSecret) missing.push("ADMIN_SESSION_SECRET");
    return { ready: missing.length === 0, missing };
  },
);

export const adminSignIn = createServerFn({ method: "POST" })
  .inputValidator((data: { key: string; password: string; pin: string }) => ({
    key: String(data?.key ?? "").slice(0, 200),
    password: String(data?.password ?? "").slice(0, 200),
    pin: String(data?.pin ?? "").slice(0, 200),
  }))
  .handler(async ({ data }) => {
    const request = getRequest();
    const rateLimitKey =
      request?.headers.get("cf-connecting-ip") ??
      request?.headers.get("x-real-ip") ??
      request?.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim() ??
      "unknown";
    const ok = await checkAdminCredentials(data, rateLimitKey);
    if (!ok) return { ok: false, token: "" };
    const token = await issueAdminToken();
    return { ok: true, token };
  });

export type AdminAccountRow = {
  userId: string;
  email: string;
  username: string;
  robloxUsername: string;
  icebux: number;
  fakebux: number;
  rounds: number;
  volume: number;
  createdAt: string;
};

export type AdminPendingRow = {
  id: string;
  userId: string;
  email: string;
  type: "DEPOSIT" | "WITHDRAW";
  amount: number;
  robloxUsername: string;
  reason: string;
  createdAt: string;
};

export type AdminTradeRow = {
  id: string;
  userId: string;
  email: string;
  symbol: string;
  side: "CALL" | "PUT";
  amount: number;
  status: "OPEN" | "GANHO" | "PERDA" | "EMPATE";
  entryPrice: number;
  exitPrice: number | null;
  profit: number;
  currency: string;
  openedAt: string;
  expiresAt: string;
  closedAt: string | null;
  settlementHash: string;
  priceSource: string;
};

export type AdminOverview = {
  totals: {
    accounts: number;
    icebuxHeld: number;
    fakebuxHeld: number;
    pendingWithdrawals: number;
    pendingWithdrawValue: number;
    pendingDeposits: number;
    pendingDepositValue: number;
    rounds: number;
    volume: number;
    paidOut: number;
  };
  accounts: AdminAccountRow[];
  pending: AdminPendingRow[];
  trades: AdminTradeRow[];
};

const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

type AdminClient = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

async function emailMap(admin: AdminClient): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const u of data?.users ?? []) {
      if (u?.id) out[u.id] = u.email ?? "";
    }
  } catch {
    // Emails stay blank if the directory is unavailable; the panel still works.
  }
  return out;
}

export const adminOverview = createServerFn({ method: "POST" })
  .inputValidator((data: { token: string }) => ({
    token: String(data?.token ?? "").slice(0, 400),
  }))
  .handler(async ({ data }): Promise<AdminOverview> => {
    await assertAdminToken(data.token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [profilesRes, walletsRes, pendingRes, tradesRes] = await Promise.all([
      supabaseAdmin.from("profiles").select("user_id,username,roblox_username,created_at"),
      supabaseAdmin.from("wallets").select("user_id,icebux,fakebux"),
      supabaseAdmin
        .from("transactions")
        .select("id,user_id,type,amount,roblox_username,reason,created_at")
        .eq("status", "PENDING")
        .order("created_at", { ascending: false })
        .limit(200),
      supabaseAdmin
        .from("trades")
        .select(
          "id,user_id,symbol,side,amount,status,entry_price,exit_price,profit,currency,opened_at,expires_at,closed_at,settlement_hash,price_source",
        )
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

    const emails = await emailMap(supabaseAdmin);

    const wallets = walletsRes.data ?? [];
    const byWallet = new Map<string, { icebux: number; fakebux: number }>();
    for (const w of wallets) {
      byWallet.set(w.user_id, { icebux: num(w.icebux), fakebux: num(w.fakebux) });
    }

    const trades = (tradesRes.data ?? []).map((t) => ({
      id: t.id,
      userId: t.user_id,
      email: emails[t.user_id] ?? "",
      symbol: t.symbol,
      side: t.side as "CALL" | "PUT",
      amount: num(t.amount),
      status: t.status as AdminTradeRow["status"],
      entryPrice: num(t.entry_price),
      exitPrice: t.exit_price === null ? null : num(t.exit_price),
      profit: num(t.profit),
      currency: t.currency,
      openedAt: t.opened_at,
      expiresAt: t.expires_at,
      closedAt: t.closed_at,
      settlementHash: t.settlement_hash,
      priceSource: t.price_source,
    }));

    const roundsByUser = new Map<string, { rounds: number; volume: number }>();
    for (const t of trades) {
      const prev = roundsByUser.get(t.userId) ?? { rounds: 0, volume: 0 };
      roundsByUser.set(t.userId, {
        rounds: prev.rounds + 1,
        volume: prev.volume + t.amount,
      });
    }

    const accounts: AdminAccountRow[] = (profilesRes.data ?? []).map((p) => {
      const w = byWallet.get(p.user_id);
      const r = roundsByUser.get(p.user_id);
      return {
        userId: p.user_id,
        email: emails[p.user_id] ?? "",
        username: p.username ?? "",
        robloxUsername: p.roblox_username ?? "",
        icebux: w?.icebux ?? 0,
        fakebux: w?.fakebux ?? 0,
        rounds: r?.rounds ?? 0,
        volume: r?.volume ?? 0,
        createdAt: p.created_at ?? "",
      };
    });

    const pending = (pendingRes.data ?? []).map((t) => ({
      id: t.id,
      userId: t.user_id,
      email: emails[t.user_id] ?? "",
      type: t.type as "DEPOSIT" | "WITHDRAW",
      amount: num(t.amount),
      robloxUsername: t.roblox_username ?? "",
      reason: t.reason ?? "",
      createdAt: t.created_at,
    }));

    const pendingWithdrawals = pending.filter((p) => p.type === "WITHDRAW");
    const pendingDeposits = pending.filter((p) => p.type === "DEPOSIT");

    return {
      totals: {
        accounts: accounts.length,
        icebuxHeld: Number(wallets.reduce((acc, w) => acc + num(w.icebux), 0).toFixed(2)),
        fakebuxHeld: Number(wallets.reduce((acc, w) => acc + num(w.fakebux), 0).toFixed(2)),
        pendingWithdrawals: pendingWithdrawals.length,
        pendingWithdrawValue: Number(
          pendingWithdrawals.reduce((acc, p) => acc + p.amount, 0).toFixed(2),
        ),
        pendingDeposits: pendingDeposits.length,
        pendingDepositValue: Number(
          pendingDeposits.reduce((acc, p) => acc + p.amount, 0).toFixed(2),
        ),
        rounds: trades.length,
        volume: Number(trades.reduce((acc, t) => acc + t.amount, 0).toFixed(2)),
        paidOut: Number(
          trades
            .filter((t) => t.status === "GANHO")
            .reduce((acc, t) => acc + t.profit, 0)
            .toFixed(2),
        ),
      },
      accounts,
      pending,
      trades,
    };
  });

export const adminReviewTransaction = createServerFn({ method: "POST" })
  .inputValidator(
    (data: { token: string; id: string; decision: "APPROVED" | "REJECTED"; reason?: string }) => ({
      token: String(data?.token ?? "").slice(0, 400),
      id: String(data?.id ?? "").slice(0, 60),
      decision: data?.decision === "APPROVED" ? ("APPROVED" as const) : ("REJECTED" as const),
      reason: String(data?.reason ?? "").slice(0, 300),
    }),
  )
  .handler(async ({ data }) => {
    await assertAdminToken(data.token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: row, error } = await supabaseAdmin
      .from("transactions")
      .select("id,user_id,type,amount,status")
      .eq("id", data.id)
      .maybeSingle();

    if (error || !row) throw new Error("Pedido não encontrado.");
    if (row.status !== "PENDING") throw new Error("Este pedido já foi revisado.");

    const amount = num(row.amount);

    // Claim the pending row before changing any wallet. This prevents two
    // concurrent admin requests from applying the same credit/refund twice.
    const { data: claimed, error: claimError } = await supabaseAdmin
      .from("transactions")
      .update({
        status: data.decision,
        reason: data.reason,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .eq("status", "PENDING")
      .select("id")
      .maybeSingle();
    if (claimError || !claimed) throw new Error("Este pedido já foi revisado.");

    if (data.decision === "REJECTED" && row.type === "WITHDRAW") {
      // The amount was held when the request was made: give it back.
      const { data: wallet } = await supabaseAdmin
        .from("wallets")
        .select("icebux")
        .eq("user_id", row.user_id)
        .maybeSingle();
      const next = Number((num(wallet?.icebux) + amount).toFixed(2));
      await supabaseAdmin
        .from("wallets")
        .update({ icebux: next, updated_at: new Date().toISOString() })
        .eq("user_id", row.user_id);
    }

    if (data.decision === "APPROVED" && row.type === "DEPOSIT") {
      const { data: wallet } = await supabaseAdmin
        .from("wallets")
        .select("icebux")
        .eq("user_id", row.user_id)
        .maybeSingle();
      const next = Number((num(wallet?.icebux) + amount).toFixed(2));
      await supabaseAdmin
        .from("wallets")
        .update({ icebux: next, updated_at: new Date().toISOString() })
        .eq("user_id", row.user_id);
    }

    return { ok: true, id: data.id, status: data.decision };
  });
