import { createFileRoute } from "@tanstack/react-router";
import { COIN_LOGO_URLS } from "@/krono/services/marketFeed";

export const Route = createFileRoute("/api/icon/$asset")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const asset = params.asset.toUpperCase();
        const logoUrl = COIN_LOGO_URLS[asset];
        if (!logoUrl) return new Response(null, { status: 404 });
        try {
          const res = await fetch(logoUrl, { signal: AbortSignal.timeout(4500) });
          if (!res.ok) throw new Error(String(res.status));
          const contentType = (res.headers.get("content-type") ?? "image/png")
            .split(";", 1)[0]
            .trim()
            .toLowerCase();
          const allowedTypes = new Set([
            "image/avif",
            "image/gif",
            "image/jpeg",
            "image/png",
            "image/svg+xml",
            "image/webp",
          ]);
          const contentLength = Number(res.headers.get("content-length") ?? "0");
          if (
            !allowedTypes.has(contentType) ||
            (contentLength > 0 && contentLength > 2 * 1024 * 1024)
          ) {
            throw new Error("Unexpected icon response");
          }
          const body = await res.arrayBuffer();
          if (body.byteLength > 2 * 1024 * 1024) throw new Error("Icon response too large");
          return new Response(body, {
            headers: {
              "Content-Type": contentType,
              "Cache-Control": "public, max-age=86400",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch {
          return new Response(null, { status: 502 });
        }
      },
    },
  },
});
