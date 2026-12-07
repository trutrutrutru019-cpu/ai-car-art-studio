// Server functions that keep the player's money and rounds in the database.
// The server decides every round result from the real market price: nobody can
// pick a winner, not from the browser and not from the admin panel.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fetchTickersFromExchanges } from "./market.server";
import { isValidRobloxVerificationToken } from "./roblox.functions";

const PAYOUT_RATE = 0.88;
const MAX_ORDER = 10_000;

const MARKET_SYMBOLS: Record<string, string> = {
  "BTC/USDT": "BTCUSDT",
  "ETH/USDT": "ETHUSDT",
  "SOL/USDT": "SOLUSDT",
  "BNB/USDT": "BNBUSDT",
  "XRP/USDT": "XRPUSDT",
  "DOGE/USDT": "DOGEUSDT",
  "ADA/USDT": "ADAUSDT",
  "AVAX/USDT": "AVAXUSDT",
  "LINK/USDT": "LINKUSDT",
  "LTC/USDT": "LTCUSDT",
};

const VALID_SIDES = new Set(["CALL", "PUT"]);
const VALID_CURRENCIES = new Set(["ICEBUX", "FAKEBUX"]);
const VALID_EXPIRATIONS = new Set([15, 30, 60, 300, 900]);

const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

type PriceResult = { price: number; source: string } | null;

async function readRealPrice(marketSymbol: string): Promise<PriceResult> {
  // Exchange APIs can fail independently of the authenticated account. A
  // short retry prevents transient upstream errors from blocking valid rounds.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const tickers = await fetchTickersFromExchanges();
      const info = tickers[marketSymbol];
      if (info && Number.isFinite(info.price) && info.price > 0) {
        return { price: info.price, source: "aggregated-exchange" };
      }
    } catch {
      // Retry once; never fabricate an entry price on the server.
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return null;
}

export type AccountSnapshot = {
  icebux: number;
  fakebux: number;
  payoutRate: number;
  robloxUsername: string;
  robloxVerified: boolean;
  transactions: Array<{
    id: string;
    type: "DEPOSIT" | "WITHDRAW";
    amount: number;
    status: "PENDING" | "APPROVED" | "REJECTED";
    robloxUsername: string;
    reason: string;
    createdAt: string;
  }>;
  trades: Array<{
    id: string;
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
  }>;
};

export const loadAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AccountSnapshot> => {
    const { supabase, userId } = context;

    const { data: profile } = await supabase
      .from("profiles")
      .select("user_id,roblox_username,username")
      .eq("user_id", userId)
      .maybeSingle();

    let meta: Record<string, unknown> | undefined;
    try {
      const { data: me } = await supabase.auth.getUser();
      meta = me?.user?.user_metadata as Record<string, unknown> | undefined;
    } catch {
      // The authenticated middleware already checked the session.
    }

    if (!profile) {
      await supabase.from("profiles").upsert({
        user_id: userId,
        roblox_username: typeof meta?.["roblox_username"] === "string" ? meta["roblox_username"] : "",
        username: typeof meta?.["roblox_username"] === "string" ? meta["roblox_username"] : "",
      });
    }

    const signupReferralCode = meta?.["referral_code"];
    if (typeof signupReferralCode === "string" && /^[a-z0-9_-]{3,32}$/i.test(signupReferralCode)) {
      await supabase.rpc("apply_referral_code_for_current_user", {
        p_code: signupReferralCode,
      });
    }

    const { data: wallet } = await supabase
      .from("wallets")
      .select("icebux,fakebux,fakebux_last_grant_date")
      .eq("user_id", userId)
      .maybeSingle();

    if (!wallet) {
      await supabase.rpc("ensure_wallet_for_current_user");
    }

    const { data: walletAfter } = await supabase
      .from("wallets")
      .select("icebux,fakebux,fakebux_last_grant_date")
      .eq("user_id", userId)
      .maybeSingle();

    if (walletAfter) {
      await supabase.rpc("grant_daily_fakebux_for_current_user");
    }
    const { data: effectiveWallet } = await supabase
      .from("wallets")
      .select("icebux,fakebux,fakebux_last_grant_date")
      .eq("user_id", userId)
      .maybeSingle();

    const [txRes, tradeRes] = await Promise.all([
      supabase
        .from("transactions")
        .select("id,type,amount,status,roblox_username,reason,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("trades")
        .select(
          "id,symbol,side,amount,status,entry_price,exit_price,profit,currency,opened_at,expires_at,closed_at,settlement_hash"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    return {
      icebux: num(effectiveWallet?.icebux),
      fakebux: num(effectiveWallet?.fakebux),
      payoutRate: PAYOUT_RATE,
      robloxUsername: profile?.roblox_username ?? "",
      robloxVerified: await isValidRobloxVerificationToken(
        userId,
        meta?.["roblox_verified_token"],
      ),
      transactions: (txRes.data ?? []).map((t) => ({
        id: t.id,
        type: t.type as "DEPOSIT" | "WITHDRAW",
        amount: num(t.amount),
        status: t.status as "PENDING" | "APPROVED" | "REJECTED",
        robloxUsername: t.roblox_username ?? "",
        reason: t.reason ?? "",
        createdAt: t.created_at,
      })),
      trades: (tradeRes.data ?? []).map((t) => ({
        id: t.id,
        symbol: t.symbol,
        side: t.side as "CALL" | "PUT",
        amount: num(t.amount),
        status: t.status as "OPEN" | "GANHO" | "PERDA" | "EMPATE",
        entryPrice: num(t.entry_price),
        exitPrice: t.exit_price === null ? null : num(t.exit_price),
        profit: num(t.profit),
        currency: t.currency,
        openedAt: t.opened_at,
        expiresAt: t.expires_at,
        closedAt: t.closed_at,
        settlementHash: t.settlement_hash,
      })),
    };
  });

export type OpenRoundResult =
  | {
      ok: true;
      tradeId: string;
      entryPrice: number;
      expiresAt: number;
      payoutRate: number;
      settlementHash: string;
      icebux: number;
      fakebux: number;
    }
  | { ok: false; error: string; icebux?: number; fakebux?: number };

export const openRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const data = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
    const symbol = typeof data.symbol === "string" ? data.symbol.trim() : "";
    const side = data.side;
    const currency = data.currency;
    const amount = typeof data.amount === "number" ? data.amount : Number.NaN;
    const durationSec = typeof data.durationSec === "number" ? data.durationSec : Number.NaN;
    if (!MARKET_SYMBOLS[symbol] || !VALID_SIDES.has(String(side)) ||
        !VALID_CURRENCIES.has(String(currency)) || !Number.isFinite(amount) ||
        !Number.isFinite(durationSec)) {
      throw new Error("Invalid round input");
    }
    return {
      symbol,
      side: side as "CALL" | "PUT",
      amount,
      currency: currency as "ICEBUX" | "FAKEBUX",
      durationSec,
    };
  })
  .handler(async ({ data, context }): Promise<OpenRoundResult> => {
    const { supabase, userId } = context;

    const marketSymbol = MARKET_SYMBOLS[data.symbol];
    if (!marketSymbol) return { ok: false, error: "Moeda não reconhecida." };
    if (!Number.isFinite(data.amount) || data.amount < 1 || data.amount > MAX_ORDER) {
      return { ok: false, error: "Valor fora dos limites permitidos." };
    }

    const now = Date.now();
    const durationSec = Math.round(data.durationSec);
    if (!Number.isInteger(data.durationSec) || !VALID_EXPIRATIONS.has(durationSec)) {
      return { ok: false, error: "Tempo de rodada inválido." };
    }
    const expiresAtMs = now + durationSec * 1000;

    const price = await readRealPrice(marketSymbol);
    if (!price) return { ok: false, error: "Não foi possível ler o preço real do mercado." };

    const { data: walletRow, error: walletError } = await supabase
      .from("wallets")
      .select("icebux,fakebux,fakebux_last_grant_date")
      .eq("user_id", userId)
      .maybeSingle();

    if (walletError) {
      console.error("[account] wallet read failed", walletError);
      return { ok: false, error: "Carteira do servidor indisponível." };
    }

    if (!walletRow) {
      return {
        ok: false,
        error: "Carteira da conta não foi inicializada no servidor.",
        icebux: 0,
        fakebux: 0,
      };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.rpc("open_trade_atomic", {
      p_user_id: userId,
      p_symbol: data.symbol,
      p_side: data.side,
      p_amount: data.amount,
      p_payout_rate: PAYOUT_RATE,
      p_entry_price: price.price,
      p_currency: data.currency,
      p_expires_at: new Date(expiresAtMs).toISOString(),
      p_price_source: price.source,
    });

    const opened = Array.isArray(created) ? created[0] : created;
    if (error || !opened) {
      const message = error?.message?.toLowerCase() ?? "";
      if (message.includes("insufficient balance")) {
        const current = data.currency === "FAKEBUX" ? num(walletRow.fakebux) : num(walletRow.icebux);
        return {
          ok: false,
          error: `Saldo insuficiente no servidor (${data.currency === "FAKEBUX" ? "FakeBux" : "IceBux"}: ${current.toFixed(2)}).`,
          icebux: num(walletRow.icebux),
          fakebux: num(walletRow.fakebux),
        };
      }
      console.error("[account] atomic trade opening failed", error);
      return { ok: false, error: "Não foi possível registrar a rodada." };
    }

    return {
      ok: true,
      tradeId: opened.trade_id,
      entryPrice: price.price,
      expiresAt: expiresAtMs,
      payoutRate: PAYOUT_RATE,
      settlementHash: opened.settlement_hash,
      icebux: num(opened.icebux),
      fakebux: num(opened.fakebux),
    };
  });

export type SettleRoundResult =
  | {
      ok: true;
      tradeId: string;
      status: "GANHO" | "PERDA" | "EMPATE";
      exitPrice: number;
      profit: number;
      icebux: number;
      fakebux: number;
      settlementHash: string;
    }
  | { ok: false; retry: boolean; error: string };

export const settleRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { tradeId: string }) => ({
    tradeId: String(data?.tradeId ?? "").slice(0, 60),
  }))
  .handler(async ({ data, context }): Promise<SettleRoundResult> => {
    const { userId } = context;
    const { supabase } = context;

    const { data: trade, error } = await supabase
      .from("trades")
      .select(
        "id,user_id,symbol,side,amount,payout_rate,entry_price,status,currency,expires_at,settlement_hash,price_source"
      )
      .eq("id", data.tradeId)
      .maybeSingle();

    if (error || !trade) return { ok: false, retry: false, error: "Rodada não encontrada." };
    if (trade.user_id !== userId) return { ok: false, retry: false, error: "Rodada de outra conta." };
    if (trade.status !== "OPEN") {
      return { ok: false, retry: false, error: "Rodada já encerrada." };
    }
    if (new Date(trade.expires_at).getTime() > Date.now()) {
      return { ok: false, retry: true, error: "A rodada ainda não terminou." };
    }

    const marketSymbol = MARKET_SYMBOLS[trade.symbol];
    if (!marketSymbol) return { ok: false, retry: false, error: "Moeda não reconhecida." };

    const price = await readRealPrice(marketSymbol);
    if (!price) {
      return { ok: false, retry: true, error: "Preço do mercado indisponível. Tentando de novo." };
    }

    const exit = price.price;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: settled, error: settlementError } = await supabaseAdmin.rpc(
      "settle_trade_atomic",
      {
        p_trade_id: trade.id,
        p_user_id: userId,
        p_exit_price: exit,
        p_price_source: price.source,
      },
    );
    const result = Array.isArray(settled) ? settled[0] : settled;
    if (settlementError || !result) {
      const message = settlementError?.message?.toLowerCase() ?? "";
      if (message.includes("already settled")) {
        return { ok: false, retry: false, error: "Rodada já encerrada." };
      }
      if (message.includes("not expired")) {
        return { ok: false, retry: true, error: "A rodada ainda não terminou." };
      }
      console.error("[account] atomic trade settlement failed", settlementError);
      return { ok: false, retry: true, error: "Não foi possível liquidar a rodada. Tentando de novo." };
    }

    return {
      ok: true,
      tradeId: result.trade_id,
      status: result.status as "GANHO" | "PERDA" | "EMPATE",
      exitPrice: num(result.exit_price),
      profit: num(result.profit),
      icebux: num(result.icebux),
      fakebux: num(result.fakebux),
      settlementHash: result.settlement_hash,
    };
  });

export type WalletRequestResult = { ok: true; id: string } | { ok: false; error: string };

export const requestDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { amount: number; robloxUsername: string }) => ({
    amount: Number(data?.amount),
    robloxUsername: String(data?.robloxUsername ?? "").slice(0, 40),
  }))
  .handler(async ({ data, context }): Promise<WalletRequestResult> => {
    const { supabase, userId } = context;
    if (!Number.isFinite(data.amount) || data.amount < 1 || data.amount > MAX_ORDER) {
      return { ok: false, error: "Valor fora dos limites permitidos." };
    }
    const { data: row, error } = await supabase
      .from("transactions")
      .insert({
        user_id: userId,
        type: "DEPOSIT",
        amount: data.amount,
        roblox_username: data.robloxUsername,
        status: "PENDING",
      })
      .select("id")
      .single();
    if (error || !row) return { ok: false, error: "Não foi possível registrar o pedido." };
    return { ok: true, id: row.id };
  });

export const requestWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { amount: number; robloxUsername: string }) => ({
    amount: Number(data?.amount),
    robloxUsername: String(data?.robloxUsername ?? "").slice(0, 40),
  }))
  .handler(async ({ data, context }): Promise<WalletRequestResult> => {
    const { userId } = context;
    if (!Number.isFinite(data.amount) || data.amount < 1 || data.amount > MAX_ORDER) {
      return { ok: false, error: "Valor fora dos limites permitidos." };
    }

    const { supabase } = context;

    const { data: row, error } = await supabase.rpc("create_withdrawal_for_current_user", {
      p_amount: data.amount,
      p_roblox_username: data.robloxUsername,
    });
    if (error || !row) {
      const message = error?.message?.toLowerCase() ?? "";
      if (message.includes("insufficient balance")) {
        return { ok: false, error: "Saldo insuficiente para sacar." };
      }
      console.error("[account] atomic withdrawal failed", error);
      return { ok: false, error: "Não foi possível registrar o pedido." };
    }
    return { ok: true, id: String(row) };
  });
