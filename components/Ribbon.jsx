"use client";

import { usePathname, useRouter } from "next/navigation";

const pages = {
  "/": ["refresh", "export"],
  "/daily": ["refresh", "export"],
  "/sales": ["refresh", "export"],
  "/payments": ["refresh", "export"],
  "/transfers": ["refresh", "export"],
  "/products": ["new", "refresh", "export"],
  "/stock": ["new", "refresh", "export"],
  "/batches": ["new", "refresh", "export"],
  "/purchases": ["refresh", "export"],
  "/movements": ["refresh", "export"],
  "/cash": ["refresh", "export"],
  "/customers": ["new", "refresh", "export"],
  "/suppliers": ["new", "refresh", "export"],
  "/costs": ["refresh", "export"],
  "/photos": ["refresh"],
  "/stations": ["refresh"],
  "/settings": ["refresh", "export"],
  "/users": ["new", "refresh"],
};

const icons = {
  new: "bbiNewProduct_Glyph.png",
  refresh: "bbiSalesRefresh_Glyph.png",
  export: "bbiSRToCsv_Glyph.png",
};
const labels = { new: "New", refresh: "Refresh", export: "Export" };

function exportTable() {
  const tables = [...document.querySelectorAll(".page-wrap table")];
  if (!tables.length) return;
  const table = tables.sort((a, b) => b.rows.length - a.rows.length)[0];
  const rows = [...table.querySelectorAll("tr")].map((tr) =>
    [...tr.querySelectorAll("th,td")]
      .map((cell) => `"${cell.innerText.replace(/"/g, '""').trim()}"`)
      .join(","),
  );
  const blob = new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "yosi-export.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function Ribbon() {
  const pathname = usePathname();
  const router = useRouter();
  const actions = pages[pathname] || ["refresh"];

  function act(action) {
    if (action === "refresh") router.refresh();
    else if (action === "export") exportTable();
    else if (action === "new") window.dispatchEvent(new CustomEvent("yosi:new"));
  }

  return (
    <div className="ribbon-bar">
      {actions.map((action) => (
        <button key={action} type="button" className="ribbon-btn" onClick={() => act(action)} title={labels[action]}>
          <img className="ribbon-icon-img" src={`/studio-icons/${icons[action]}`} alt="" />
          {labels[action]}
        </button>
      ))}
      <div className="ribbon-sep" />
      <button type="button" className="ribbon-btn" onClick={() => router.refresh()} title="Reload">
        <span className="ico">🔁</span>
        Reload
      </button>
    </div>
  );
}
