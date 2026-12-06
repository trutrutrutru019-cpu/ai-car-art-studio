export type AppRoute =
  | "landing"
  | "login"
  | "register"
  | "trading"
  | "copy"
  | "referrals"
  | "coins"
  | "free-money"
  | "ranking"
  | "profile"
  | "admin";

export const APP_ROUTE_PATHS: Record<AppRoute, string> = {
  landing: "/",
  login: "/login",
  register: "/register",
  trading: "/trading",
  copy: "/copy-trade",
  referrals: "/referrals",
  coins: "/coins",
  "free-money": "/free-money",
  ranking: "/ranking",
  profile: "/profile",
  admin: "/control/3f54b103-051e-4c61-a80a-7a660c74751e",
};

export function routeForTab(tab: Exclude<AppRoute, "landing" | "login" | "register" | "admin">) {
  return APP_ROUTE_PATHS[tab];
}
