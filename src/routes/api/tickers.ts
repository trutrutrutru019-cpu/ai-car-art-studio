import { createFileRoute } from "@tanstack/react-router";
import { fetchTickersFromExchanges } from "@/lib/market.server";

export const Route = createFileRoute("/api/tickers")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const tickers = await fetchTickersFromExchanges();
          return Response.json({ tickers }, { headers: { "Cache-Control": "no-store" } });
        } catch (err) {
          return Response.json(
            { error: err instanceof Error ? err.message : "Tickers unavailable" },
            { status: 502 },
          );
        }
      },
    },
  },
});
