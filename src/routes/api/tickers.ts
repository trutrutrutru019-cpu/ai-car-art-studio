import { createFileRoute } from "@tanstack/react-router";
import { fetchTickersFromExchanges } from "@/lib/market.server";

export const Route = createFileRoute("/api/tickers")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const tickers = await fetchTickersFromExchanges();
          return Response.json(
            { tickers },
            {
              headers: {
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
              },
            },
          );
        } catch (err) {
          console.error("[market] tickers unavailable", err);
          return Response.json({ error: "Market data unavailable" }, { status: 502 });
        }
      },
    },
  },
});
