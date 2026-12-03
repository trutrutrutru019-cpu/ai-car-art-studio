import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Entrar — IceOption" }] }),
  component: () => <RouteApp initialRoute="login" />,
});
