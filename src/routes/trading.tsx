import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/trading")({
  head: () => ({ meta: [{ title: "Trading — IceOption" }] }),
  component: () => <RouteApp initialRoute="trading" />,
});
