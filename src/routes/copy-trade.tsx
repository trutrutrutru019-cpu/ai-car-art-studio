import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/copy-trade")({
  head: () => ({ meta: [{ title: "Copy Trade — IceOption" }] }),
  component: () => <RouteApp initialRoute="copy" />,
});
