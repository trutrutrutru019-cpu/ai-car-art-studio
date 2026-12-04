import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import type { AppRoute } from "./routes";

const IceOptionApp = lazy(() => import("./App"));

function Loading() {
  return <div className="min-h-screen bg-[var(--k-bg)]" />;
}

export function RouteApp({ initialRoute }: { initialRoute: AppRoute }) {
  return (
    <ClientOnly fallback={<Loading />}>
      <Suspense fallback={<Loading />}>
        <IceOptionApp initialRoute={initialRoute} />
      </Suspense>
    </ClientOnly>
  );
}
