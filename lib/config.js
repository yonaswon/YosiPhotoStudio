const fallback =
  process.env.NODE_ENV === "production"
    ? "https://yosistudio.duckdns.org"
    : "http://127.0.0.1:8000";

export const API_URL = process.env.API_URL || fallback;
export const TOKEN_COOKIE = "yosi_token";
export const ROLE_COOKIE = "yosi_role";
