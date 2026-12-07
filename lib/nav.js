export const navGroups = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: "overview.svg" },
      { href: "/sales", label: "Sales", icon: "prop_sale_1.png" },
      { href: "/payments", label: "Payments", icon: "bbiSalesPrint_LargeGlyph.png" },
      { href: "/daily", label: "Sales report", icon: "prop_003-sales.png" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { href: "/products", label: "Products", icon: "nbiMaintain_LargeImage.png" },
      { href: "/stock", label: "Stock", icon: "prop_001-stock.png" },
      { href: "/purchases", label: "Purchases", icon: "prop_002-purchase-order.png" },
      { href: "/batches", label: "Batches", icon: "nbiNewBatch_LargeImage.png" },
      { href: "/categories", label: "Categories", icon: "nbiPreferences_LargeImage.png" },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/transfers", label: "Cash & transfers", icon: "bbiSalesPrint_LargeGlyph.png" },
      { href: "/employee/transfers", label: "Employee transfers", icon: "prop_sale_1.png" },
      { href: "/cash", label: "Cash ledger", icon: "prop_sale_1.png" },
      { href: "/costs", label: "Costs", icon: "prop_purchase_1.png" },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/customers", label: "Customers", icon: "bbiNewCustomer_Glyph.png" },
      { href: "/suppliers", label: "Suppliers", icon: "bbiNewSupplier_Glyph.png" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/movements", label: "Stock movements", icon: "bbiShowStock_Glyph.png" },
      { href: "/photos", label: "Photos", icon: "bbiSalesViewPhoto_LargeGlyph.png" },
      { href: "/stations", label: "Shop PC", icon: "prop_lock.png" },
      { href: "/settings", label: "Preferences", icon: "nbiPreferences_LargeImage.png" },
      { href: "/users", label: "Users", icon: "nbiUsers_LargeImage.png" },
    ],
  },
];

export const allNavItems = navGroups.flatMap((group) => group.items);

export const mobilePrimary = [
  { href: "/", label: "Home", icon: "overview.svg" },
  { href: "/sales", label: "Sales", icon: "prop_sale_1.png" },
  { href: "/stock", label: "Stock", icon: "prop_001-stock.png" },
  { href: "/products", label: "Products", icon: "nbiMaintain_LargeImage.png" },
];

export function isActive(pathname, href) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function pageLabel(pathname) {
  const match = allNavItems
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.label || "Admin console";
}
