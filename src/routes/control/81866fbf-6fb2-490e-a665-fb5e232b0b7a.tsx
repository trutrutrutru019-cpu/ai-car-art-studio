import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute(
  "/control/81866fbf-6fb2-490e-a665-fb5e232b0b7a",
)({
  head: () => ({ meta: [{ title: "Administração — IceOption" }] }),
  component: () => <RouteApp initialRoute="admin" />,
});
