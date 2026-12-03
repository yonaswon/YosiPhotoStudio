"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const groups = [
  {
    label: "Main",
    items: [
      { href: "/", label: "Overview", icon: "overview.svg" },
      { href: "/products", label: "Products", icon: "nbiMaintain_LargeImage.png" },
      { href: "/sales", label: "Sales", icon: "prop_sale_1.png" },
      { href: "/transfers", label: "Cash & Transfers", icon: "bbiSalesPrint_LargeGlyph.png" },
    ],
  },
  {
    label: "Reports",
    items: [
      { href: "/daily", label: "Sales Report", icon: "prop_003-sales.png" },
      { href: "/cash", label: "Cash ledger", icon: "prop_sale_1.png" },
      { href: "/stock", label: "Stock", icon: "prop_001-stock.png" },
    ],
  },
  {
    label: "Settings",
    items: [
      { href: "/settings", label: "Preferences", icon: "nbiPreferences_LargeImage.png" },
      { href: "/users", label: "Users", icon: "nbiUsers_LargeImage.png" },
      { href: "/stations", label: "Shop PC", icon: "prop_lock.png" },
    ],
  },
  {
    label: "Remote",
    items: [
      { href: "/payments", label: "Payments", icon: "bbiSalesPrint_LargeGlyph.png" },
      { href: "/photos", label: "Photos", icon: "bbiSalesViewPhoto_LargeGlyph.png" },
    ],
  },
];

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
      {groups.map((group) => (
        <section key={group.label} className="side-group">
          <header className="side-group-head">
            <span className="chevron">▾</span>
            {group.label}
          </header>
          <div className="side-items">
            {group.items.map((item) => (
              <Link key={item.href} href={item.href} className={`side-item ${pathname === item.href ? "active" : ""}`}>
                <img className="side-icon-img" src={`/studio-icons/${item.icon}`} alt="" />
                <span className="side-label">{item.label}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <div className="sidebar-footer">
        <span>{company || "Yosi Photo Studio"}</span>
        <button className="logout" onClick={logout}>Sign out</button>
      </div>
    </aside>
  );
}
