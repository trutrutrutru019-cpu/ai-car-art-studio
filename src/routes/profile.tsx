import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Meu perfil — IceOption" }] }),
  component: () => <RouteApp initialRoute="profile" />,
});
