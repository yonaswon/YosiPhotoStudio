"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const items = [
  { href: "/", label: "Overview", icon: "◈" },
  { href: "/sales", label: "Sales", icon: "▤" },
  { href: "/payments", label: "Payments & proofs", icon: "⇄" },
  { href: "/transfers", label: "Cash transfers", icon: "⇧" },
  { href: "/costs", label: "Costs", icon: "≡" },
  { href: "/products", label: "Products & costs", icon: "◫" },
  { href: "/photos", label: "Photos", icon: "▣" },
  { href: "/settings", label: "Settings", icon: "⚙" },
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
      <div className="brand">
        <div className="brand-mark">YP</div>
        <div>
          <div className="brand-name">{company || "Yosi Photo"}</div>
          <div className="brand-sub">Admin</div>
        </div>
      </div>

      <nav className="nav">
        {items.map((item) => (
          <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}>
            <span className="nav-icon">{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span>Local-first - syncs when online</span>
        <button className="logout" onClick={logout}>Sign out</button>
      </div>
    </aside>
  );
}
