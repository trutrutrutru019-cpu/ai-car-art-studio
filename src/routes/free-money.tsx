import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/free-money")({
  head: () => ({ meta: [{ title: "Free Money — IceOption" }] }),
  component: () => <RouteApp initialRoute="free-money" />,
});
