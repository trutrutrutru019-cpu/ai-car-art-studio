import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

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
  component: () => <RouteApp initialRoute="landing" />,
});
