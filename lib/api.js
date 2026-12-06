import { cookies } from "next/headers";

import { API_URL, TOKEN_COOKIE } from "./config";

/**
 * Server-side API call. It never throws for transport/parse problems: pages
 * receive `{ data, error, unauthorized }` and can show a proper message.
 */
export async function apiFetch(path, options = {}) {
  const store = await cookies();
  const token = store.get(TOKEN_COOKIE)?.value;
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Token ${token}`;
  }
  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch {
    return {
      data: null,
      error: `Cannot reach the shop server at ${API_URL}. Check that the backend is running and the network is connected.`,
    };
  }
  if (response.status === 401) {
    return { unauthorized: true, data: null, error: "Your session expired. Sign in again." };
  }
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      return {
        data: null,
        error: response.ok
          ? "The server returned an unexpected response."
          : `The server returned HTTP ${response.status}.`,
      };
    }
  }
  if (!response.ok) {
    return {
      data: null,
      error: (data && (data.detail || data.error)) || `Request failed (HTTP ${response.status}).`,
    };
  }
  return { data };
}
