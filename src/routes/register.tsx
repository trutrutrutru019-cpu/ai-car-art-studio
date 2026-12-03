import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/register")({
  head: () => ({ meta: [{ title: "Criar conta — IceOption" }] }),
  component: () => <RouteApp initialRoute="register" />,
});
