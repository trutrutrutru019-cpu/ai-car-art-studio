import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/ranking")({
  head: () => ({ meta: [{ title: "Ranking — IceOption" }] }),
  component: () => <RouteApp initialRoute="ranking" />,
});
