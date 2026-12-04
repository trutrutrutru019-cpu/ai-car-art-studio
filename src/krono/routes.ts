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
  admin: "/control/81866fbf-6fb2-490e-a665-fb5e232b0b7a",
};

export function routeForTab(tab: Exclude<AppRoute, "landing" | "login" | "register" | "admin">) {
  return APP_ROUTE_PATHS[tab];
}
