import { createFileRoute } from "@tanstack/react-router";
import { RouteApp } from "@/krono/RouteApp";

export const Route = createFileRoute("/referrals")({
  head: () => ({ meta: [{ title: "Referrals — IceOption" }] }),
  component: () => <RouteApp initialRoute="referrals" />,
});
