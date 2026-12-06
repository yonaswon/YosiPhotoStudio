"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { isActive, navGroups } from "../lib/nav";

export default function Sidebar({ company }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="sidebar">
      <div className="brand side-brand">
        <div className="brand-mark">YP</div>
        <div>
          <div className="brand-name">Yosi Studio</div>
          <div className="brand-sub">Admin console</div>
        </div>
      </div>

      <nav className="side-nav" aria-label="Main navigation">
        {navGroups.map((group) => (
          <section key={group.label} className="side-group">
            <header className="side-group-head">{group.label}</header>
            <div className="side-items">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`side-item ${active ? "active" : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    <img className="side-icon-img" src={`/studio-icons/${item.icon}`} alt="" />
                    <span className="side-label">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span className="sidebar-company">{company || "Yosi Photo Studio"}</span>
        <button className="logout" onClick={logout}>Sign out</button>
      </div>
    </aside>
  );
}
