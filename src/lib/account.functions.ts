// Server functions that keep the player's money and rounds in the database.
// The server decides every round result from the real market price: nobody can
// pick a winner, not from the browser and not from the admin panel.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fetchTickersFromExchanges } from "./market.server";

const PAYOUT_RATE = 0.88;
const MAX_ORDER = 10_000;
const STARTING_ICEDBUX = 0;
const DAILY_FAKEBUX_GRANT = 100;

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

    if (!profile) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      let roblox = "";
      try {
        const { data: me } = await supabase.auth.getUser();
        const meta = me?.user?.user_metadata as Record<string, unknown> | undefined;
        if (typeof meta?.["roblox_username"] === "string") {
          roblox = meta["roblox_username"];
        }
      } catch {
        // Profile is created with an empty name; the player can set it later.
      }
      await supabaseAdmin.from("profiles").upsert({
        user_id: userId,
        roblox_username: roblox,
        username: roblox,
      });
    }

    const { data: wallet } = await supabase
      .from("wallets")
      .select("icebux,fakebux,fakebux_last_grant_date")
      .eq("user_id", userId)
      .maybeSingle();

    if (!wallet) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("wallets").upsert({
        user_id: userId,
        icebux: STARTING_ICEDBUX,
        fakebux: 0,
        fakebux_last_grant_date: null,
      });
    }

    const { data: walletAfter } = await supabase
      .from("wallets")
      .select("icebux,fakebux,fakebux_last_grant_date")
      .eq("user_id", userId)
      .maybeSingle();

    const today = new Date().toISOString().slice(0, 10);
    let effectiveWallet = walletAfter;
    if (walletAfter && walletAfter.fakebux_last_grant_date !== today) {
      const { data: granted } = await (await import("@/integrations/supabase/client.server")).supabaseAdmin
        .from("wallets")
        .update({
          fakebux: Number(walletAfter.fakebux ?? 0) + DAILY_FAKEBUX_GRANT,
          fakebux_last_grant_date: today,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .or(`fakebux_last_grant_date.is.null,fakebux_last_grant_date.neq.${today}`)
        .select("icebux,fakebux,fakebux_last_grant_date")
        .maybeSingle();
      effectiveWallet = granted ?? walletAfter;
    }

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

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");


    let { data: walletRow, error: walletError } = await supabaseAdmin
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

    if (
      data.currency === "FAKEBUX" &&
      walletRow.fakebux_last_grant_date !== new Date().toISOString().slice(0, 10)
    ) {
      const today = new Date().toISOString().slice(0, 10);
      const { data: granted, error: grantError } = await supabaseAdmin
        .from("wallets")
        .update({
          fakebux: Number((num(walletRow.fakebux) + DAILY_FAKEBUX_GRANT).toFixed(2)),
          fakebux_last_grant_date: today,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .or(`fakebux_last_grant_date.is.null,fakebux_last_grant_date.neq.${today}`)
        .select("icebux,fakebux,fakebux_last_grant_date")
        .maybeSingle();
      if (grantError) {
        console.error("[account] fakebux grant failed", grantError);
        return { ok: false, error: "Carteira do servidor indisponível." };
      }
      walletRow = granted ?? walletRow;
    }

    const has = data.currency === "FAKEBUX" ? num(walletRow?.fakebux) : num(walletRow?.icebux);
    if (has < data.amount) {
      return {
        ok: false,
        error: `Saldo insuficiente no servidor (${data.currency === "FAKEBUX" ? "FakeBux" : "IceBux"}: ${has.toFixed(2)}).`,
        icebux: num(walletRow.icebux),
        fakebux: num(walletRow.fakebux),
      };
    }

    const next = Number((has - data.amount).toFixed(2));
    const debit = await supabaseAdmin
      .from("wallets")
      .update(
        data.currency === "FAKEBUX"
          ? { fakebux: next, updated_at: new Date().toISOString() }
          : { icebux: next, updated_at: new Date().toISOString() }
      )
      .eq("user_id", userId)
      .gte(data.currency === "FAKEBUX" ? "fakebux" : "icebux", data.amount)
      .select("user_id");

    if (!debit.data || debit.data.length === 0) {
      return {
        ok: false,
        error: "O saldo mudou antes do débito. Atualize a carteira e tente novamente.",
        icebux: num(walletRow.icebux),
        fakebux: num(walletRow.fakebux),
      };
    }

    const { data: created, error } = await supabaseAdmin
      .from("trades")
      .insert({
        user_id: userId,
        symbol: data.symbol,
        side: data.side,
        amount: data.amount,
        payout_rate: PAYOUT_RATE,
        entry_price: price.price,
        currency: data.currency,
        expires_at: new Date(expiresAtMs).toISOString(),
        price_source: price.source,
      })
      .select("id,settlement_hash")
      .single();

    if (error || !created) {
      // Give the stake back if the round could not be recorded.
      await supabaseAdmin
        .from("wallets")
        .update(
          data.currency === "FAKEBUX"
            ? { fakebux: Number((has).toFixed(2)) }
            : { icebux: Number((has).toFixed(2)) }
        )
        .eq("user_id", userId);
      return { ok: false, error: "Não foi possível registrar a rodada." };
    }

    return {
      ok: true,
      tradeId: created.id,
      entryPrice: price.price,
      expiresAt: expiresAtMs,
      payoutRate: PAYOUT_RATE,
      settlementHash: created.settlement_hash,
      icebux: num(data.currency === "FAKEBUX" ? walletRow?.icebux : next),
      fakebux: num(data.currency === "FAKEBUX" ? next : walletRow?.fakebux),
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: trade, error } = await supabaseAdmin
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

    const entry = num(trade.entry_price);
    const exit = price.price;
    const amount = num(trade.amount);
    const payoutRate = num(trade.payout_rate);
    const wantsAbove = trade.side === "CALL";

    let status: "GANHO" | "PERDA" | "EMPATE";
    if (exit === entry) status = "EMPATE";
    else if (wantsAbove ? exit > entry : exit < entry) status = "GANHO";
    else status = "PERDA";

    const profit =
      status === "GANHO"
        ? Number((amount * payoutRate).toFixed(2))
        : status === "PERDA"
        ? Number((-amount).toFixed(2))
        : 0;

    // Close the round first; only the call that actually closes it may pay out.
    const { data: claimed } = await supabaseAdmin
      .from("trades")
      .update({
        status,
        exit_price: exit,
        profit,
        closed_at: new Date().toISOString(),
        price_source: price.source,
      })
      .eq("id", trade.id)
      .eq("status", "OPEN")
      .select("id");
    if (!claimed || claimed.length === 0) {
      return { ok: false, retry: false, error: "Rodada já encerrada." };
    }

    const { data: walletRow } = await supabaseAdmin
      .from("wallets")
      .select("icebux,fakebux")
      .eq("user_id", userId)
      .maybeSingle();

    const isFake = trade.currency === "FAKEBUX";
    const current = isFake ? num(walletRow?.fakebux) : num(walletRow?.icebux);
    const credit =
      status === "GANHO"
        ? amount + profit
        : status === "EMPATE"
        ? amount
        : 0;
    const nextBalance = Number((current + credit).toFixed(2));

    await supabaseAdmin
      .from("wallets")
      .update(
        isFake
          ? { fakebux: nextBalance, updated_at: new Date().toISOString() }
          : { icebux: nextBalance, updated_at: new Date().toISOString() }
      )
      .eq("user_id", userId);

    return {
      ok: true,
      tradeId: trade.id,
      status,
      exitPrice: exit,
      profit,
      icebux: isFake ? num(walletRow?.icebux) : nextBalance,
      fakebux: isFake ? nextBalance : num(walletRow?.fakebux),
      settlementHash: trade.settlement_hash,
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

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: walletRow } = await supabaseAdmin
      .from("wallets")
      .select("icebux")
      .eq("user_id", userId)
      .maybeSingle();

    const has = num(walletRow?.icebux);
    if (has < data.amount) return { ok: false, error: "Saldo insuficiente para sacar." };

    const next = Number((has - data.amount).toFixed(2));
    const held = await supabaseAdmin
      .from("wallets")
      .update({ icebux: next, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .gte("icebux", data.amount)
      .select("user_id");

    if (!held.data || held.data.length === 0) {
      return { ok: false, error: "Saldo insuficiente para sacar." };
    }

    const { data: row, error } = await supabaseAdmin
      .from("transactions")
      .insert({
        user_id: userId,
        type: "WITHDRAW",
        amount: data.amount,
        roblox_username: data.robloxUsername,
        status: "PENDING",
      })
      .select("id")
      .single();

    if (error || !row) {
      await supabaseAdmin
        .from("wallets")
        .update({ icebux: has })
        .eq("user_id", userId);
      return { ok: false, error: "Não foi possível registrar o pedido." };
    }

    return { ok: true, id: row.id };
  });
