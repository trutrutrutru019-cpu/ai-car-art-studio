import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const IceOptionApp = lazy(() => import("@/krono/App"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "IceOption — Previsão de alta ou baixa em tempo real" },
      {
        name: "description",
        content: "Marque alta ou baixa em rodadas rápidas com gráfico ao vivo e ganhe a cada acerto.",
      },
      { property: "og:title", content: "IceOption — Previsão de alta ou baixa em tempo real" },
      {
        property: "og:description",
        content: "Marque alta ou baixa em rodadas rápidas com gráfico ao vivo e ganhe a cada acerto.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Loading() {
  return <div className="min-h-screen bg-[var(--k-bg)]" />;
}

function Index() {
  return (
    <ClientOnly fallback={<Loading />}>
      <Suspense fallback={<Loading />}>
        <IceOptionApp />
      </Suspense>
    </ClientOnly>
  );
}
