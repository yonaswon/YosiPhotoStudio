import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import Ribbon from "../../components/Ribbon";
import Sidebar from "../../components/Sidebar";
import MobileChrome from "../../components/MobileChrome";
import ResponsiveTables from "../../components/ResponsiveTables";
import LiveProvider from "../../components/LiveProvider";
import LiveToasts from "../../components/LiveToasts";
import StatusBar from "../../components/StatusBar";
import { apiFetch } from "../../lib/api";
import { TOKEN_COOKIE } from "../../lib/config";

export default async function DashboardLayout({ children }) {
  const store = await cookies();
  if (!store.get(TOKEN_COOKIE)) {
    redirect("/login");
  }
  const { data, error } = await apiFetch("/settings");
  return (
    <>
      <LiveProvider />
      <LiveToasts />
      <MobileChrome company={data?.company_name} />
      <ResponsiveTables />
      <div className="window">
        <div className="shell">
          <Sidebar company={data?.company_name} />
          <main className="content">
            <Ribbon />
            <div className="page-wrap">
              {error ? <div className="error" style={{ marginBottom: 14 }}>{error}</div> : null}
              {children}
            </div>
            <StatusBar />
          </main>
        </div>
      </div>
    </>
  );
}
