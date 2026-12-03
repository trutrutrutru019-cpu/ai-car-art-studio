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
  admin: "/admin",
};

export function routeForTab(tab: Exclude<AppRoute, "landing" | "login" | "register" | "admin">) {
  return APP_ROUTE_PATHS[tab];
}
