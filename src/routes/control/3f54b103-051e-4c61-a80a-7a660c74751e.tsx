import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute(
  "/control/3f54b103-051e-4c61-a80a-7a660c74751e",
)({
  head: () => ({ meta: [{ title: "Administração — IceOption" }] }),
  component: () => <RouteApp initialRoute="admin" />,
});
