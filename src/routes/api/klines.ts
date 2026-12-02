import { createFileRoute } from "@tanstack/react-router";
import { fetchKlinesFromExchanges, VALID_INTERVALS, VALID_SYMBOLS } from "@/lib/market.server";

export const Route = createFileRoute("/api/klines")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const symbol = (url.searchParams.get("symbol") ?? "BTCUSDT").toUpperCase();
        const interval = url.searchParams.get("interval") ?? "5m";
        const raw = Number(url.searchParams.get("limit") ?? 220);
        const limit = Math.min(300, Math.max(20, Number.isFinite(raw) ? raw : 220));
        if (!VALID_SYMBOLS.has(symbol) || !VALID_INTERVALS.has(interval)) {
          return Response.json({ error: "Invalid symbol or interval" }, { status: 400 });
        }
        try {
          const result = await fetchKlinesFromExchanges(symbol, interval, limit);
          return Response.json(result, { headers: { "Cache-Control": "no-store" } });
        } catch (err) {
          return Response.json(
            { error: err instanceof Error ? err.message : "Market data unavailable" },
            { status: 502 },
          );
        }
      },
    },
  },
});
