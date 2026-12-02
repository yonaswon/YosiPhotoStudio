import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import Sidebar from "../../components/Sidebar";
import { apiFetch } from "../../lib/api";
import { TOKEN_COOKIE } from "../../lib/config";

export default async function DashboardLayout({ children }) {
  const store = await cookies();
  if (!store.get(TOKEN_COOKIE)) {
    redirect("/login");
  }
  const { data } = await apiFetch("/settings");
  return (
    <div className="shell">
      <Sidebar company={data?.company_name} />
      <main className="content">{children}</main>
    </div>
  );
}
