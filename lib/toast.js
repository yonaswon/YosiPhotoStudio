/** Tiny global toast bus: callable from any client component, rendered by <ToastViewport/>. */
export function toast(text, tone = "info", timeout = 4200) {
  if (typeof window === "undefined" || !text) return;
  window.dispatchEvent(new CustomEvent("yosi:toast", { detail: { text: String(text), tone, timeout } }));
}
