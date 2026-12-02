import { createFileRoute } from "@tanstack/react-router";
import { FALLBACK_BINANCE_LOGOS } from "@/lib/market.server";

export const Route = createFileRoute("/api/icon/$asset")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const asset = params.asset.toUpperCase();
        const logoUrl = (FALLBACK_BINANCE_LOGOS as Record<string, string>)[asset];
        if (!logoUrl) return new Response(null, { status: 404 });
        try {
          const res = await fetch(logoUrl, { signal: AbortSignal.timeout(4500) });
          if (!res.ok) throw new Error(String(res.status));
          return new Response(await res.arrayBuffer(), {
            headers: {
              "Content-Type": res.headers.get("content-type") ?? "image/png",
              "Cache-Control": "public, max-age=86400",
            },
          });
        } catch {
          return new Response(null, { status: 502 });
        }
      },
    },
  },
});
