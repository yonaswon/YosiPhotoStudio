import Link from "next/link";
import { redirect } from "next/navigation";

import EmployeeLogout from "../../components/EmployeeLogout";
import { apiFetch } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function EmployeeLayout({ children }) {
  const { data: user, unauthorized } = await apiFetch("/me");
  if (unauthorized || !user) {
    redirect("/login");
  }
  if (!user.is_staff && user.role !== "employee") {
    redirect("/login");
  }
  return (
    <div className="employee-shell">
      <header className="employee-topbar">
        <div className="employee-brand">
          <span className="brand-mark">YP</span>
          <div>
            <div className="brand-name">Yosi Photo Studio</div>
            <div className="brand-sub">Employee transfers</div>
          </div>
        </div>
        <div className="employee-user">
          <span>{user.name || user.username}</span>
          {user.is_staff ? <Link className="btn ghost small" href="/">Admin dashboard</Link> : null}
          <EmployeeLogout />
        </div>
      </header>
      <main className="employee-main">
        <div className="employee-wrap">{children}</div>
      </main>
    </div>
  );
}
