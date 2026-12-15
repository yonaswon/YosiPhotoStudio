export const navGroups = [
  {
    key: "main",
    label: "Main",
    headerIcon: "home",
    items: [
      { href: "/products", label: "Products", tabLabel: "Maintain", icon: "products" },
      { href: "/sales", label: "Sales", tabLabel: "Sales", icon: "sales" },
      { href: "/transfers", label: "Cash & Transfers", tabLabel: "Cash & Transfers", icon: "cash" },
    ],
  },
  {
    key: "reports",
    label: "Reports",
    headerIcon: "clipboard",
    items: [
      { href: "/reports/sales", label: "Sales Report", tabLabel: "Sales Report", icon: "salesReport" },
      { href: "/stock", label: "Stock", tabLabel: "Stock", icon: "stock" },
      { href: "/changes", label: "Latest changes", tabLabel: "Latest changes", icon: "changes" },
    ],
  },
  {
    key: "settings",
    label: "Settings",
    headerIcon: "gear",
    items: [
      { href: "/change-password", label: "Change Password", tabLabel: "Change Password", icon: "changePassword" },
      { href: "/preferences", label: "Preferences", tabLabel: "Preferences", icon: "preferences" },
      { href: "/users", label: "Users", tabLabel: "Users", icon: "users" },
      { href: "/integrations", label: "Integrations", tabLabel: "Integrations", icon: "integrations" },
    ],
  },
  {
    key: "more",
    label: "More",
    headerIcon: "dots",
    items: [
      { href: "/payments", label: "Payments & proofs", tabLabel: "Payments & proofs", icon: "payments" },
    ],
  },
];

export const allNavItems = navGroups.flatMap((group) => group.items);

/** Extra (hidden from the sidebar) routes still get a readable tab name. */
export const extraTabLabels = {
  "/products/[code]": "Product",
  "/customers": "Customers",
  "/suppliers": "Suppliers",
  "/purchases": "Purchases",
  "/batches": "Batches",
  "/photos": "Photos",
  "/costs": "Costs",
};

/** Old web routes that now live on a desktop-style screen. */
export const routeAliases = {
  "/daily": "/reports/sales",
  "/cash": "/transfers",
  "/categories": "/preferences",
  "/stations": "/changes",
  "/movements": "/stock",
  "/settings": "/integrations",
};

export function canonicalPath(pathname) {
  return routeAliases[pathname] || pathname;
}

export function isActive(pathname, href) {
  const path = canonicalPath(pathname);
  if (href === "/") return path === "/";
  return path === href || path.startsWith(`${href}/`);
}

export function itemForPath(pathname) {
  const path = canonicalPath(pathname);
  const sorted = [...allNavItems].sort((a, b) => b.href.length - a.href.length);
  return sorted.find((item) => isActive(path, item.href)) || null;
}

export function pageLabel(pathname) {
  const item = itemForPath(pathname);
  if (item) return item.tabLabel || item.label;
  if (pathname.startsWith("/products/")) return "Product";
  if (pathname.startsWith("/sales/")) return "Invoice";
  if (pathname.startsWith("/transfers/")) return "Transfer";
  return extraTabLabels[pathname] || "Admin console";
}

/** Labels used by the document tab strip. */
export const tabLabels = {
  "/": "Home",
  ...Object.fromEntries(allNavItems.map((item) => [item.href, item.tabLabel || item.label])),
  ...extraTabLabels,
};

export const mobilePrimary = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/products", label: "Products", icon: "products" },
  { href: "/sales", label: "Sales", icon: "sales" },
  { href: "/transfers", label: "Cash", icon: "cash" },
];
