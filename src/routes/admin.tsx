import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Administração — IceOption" }] }),
  component: () => <RouteApp initialRoute="admin" />,
});
