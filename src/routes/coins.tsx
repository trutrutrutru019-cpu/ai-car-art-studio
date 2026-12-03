import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/coins")({
  head: () => ({ meta: [{ title: "Coins — IceOption" }] }),
  component: () => <RouteApp initialRoute="coins" />,
});
