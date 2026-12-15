import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import AppShell from "../../components/AppShell";
import LiveProvider from "../../components/LiveProvider";
import Toaster from "../../components/Toast";
import { apiFetch } from "../../lib/api";
import { TOKEN_COOKIE } from "../../lib/config";

export default async function DashboardLayout({ children }) {
  const store = await cookies();
  if (!store.get(TOKEN_COOKIE)) {
    redirect("/login");
  }
  const [{ data: me, unauthorized }, { data: settings }] = await Promise.all([
    apiFetch("/me"),
    apiFetch("/settings"),
  ]);
  if (unauthorized) {
    redirect("/login");
  }
  if (me?.role === "employee") {
    redirect("/employee/transfers");
  }
  return (
    <>
      <LiveProvider />
      <Toaster />
      <AppShell user={me || {}} company={settings?.company_name || "Yosi Photo Studio"}>
        {children}
      </AppShell>
    </>
  );
}
