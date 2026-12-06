import Link from "next/link";

import FilterChips from "../../../components/FilterChips";
import Pagination from "../../../components/Pagination";
import StockAddForm from "../../../components/StockAddForm";
import { apiFetch } from "../../../lib/api";
import { clean, dateTime, money } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function StockPage({ searchParams }) {
  const params = await searchParams;
  const page = Math.max(1, Number(params?.page || 1));
  const q = params?.q || "";
  const category = params?.category || "";
  const stockFilter = params?.stock || "";

  const [{ data: stockData }, { data: movementData }, { data: productsData }] = await Promise.all([
    apiFetch("/stock"),
    apiFetch("/stock/movements?page_size=25"),
    apiFetch("/products?all=1"),
  ]);

  const productByCode = new Map((productsData?.results || []).map((product) => [product.code, product]));
  const allRows = (stockData?.results || []).map((row) => ({
    ...row,
    category: clean(productByCode.get(row.code)?.category) || "Uncategorized",
  }));

  const categoryCounts = new Map();
  for (const row of allRows) categoryCounts.set(row.category, (categoryCounts.get(row.category) || 0) + 1);
  const categoryOptions = [
    { value: "", label: "All categories", count: allRows.length },
    ...[...categoryCounts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, count]) => ({ value: name, label: name, count })),
  ];

  const lowStock = allRows.filter((row) => Number(row.quantity) > 0 && Number(row.quantity) <= 5).length;
  const outOfStock = allRows.filter((row) => Number(row.quantity) <= 0).length;

  let rows = allRows;
  if (q) {
    const needle = q.toLowerCase();
    rows = rows.filter((row) => `${row.name} ${row.code}`.toLowerCase().includes(needle));
  }
  if (category) rows = rows.filter((row) => row.category === category);
  if (stockFilter === "low") rows = rows.filter((row) => Number(row.quantity) > 0 && Number(row.quantity) <= 5);
  if (stockFilter === "out") rows = rows.filter((row) => Number(row.quantity) <= 0);

  const movements = movementData?.results || [];
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visibleRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const totalValue = visibleRows.reduce((sum, row) => sum + Number(row.value || 0), 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Stock</h1>
          <p className="subtitle">
            {rows.length} of {allRows.length} product(s) matched · page value {money(totalValue)} ETB · every change is sent to the shop PC.
          </p>
        </div>
      </div>

      <div className="stat-strip">
        <div><span>Matched</span><strong>{rows.length}</strong></div>
        <div><span>Categories</span><strong>{Math.max(0, categoryOptions.length - 1)}</strong></div>
        <div><span>Low stock</span><strong className={lowStock ? "value-warn" : ""}>{lowStock}</strong></div>
        <div><span>Out of stock</span><strong className={outOfStock ? "value-neg" : ""}>{outOfStock}</strong></div>
        <div><span>Page value</span><strong>{money(totalValue)}</strong></div>
      </div>

      <div className="stock-filters">
        <FilterChips
          options={categoryOptions}
          value={category}
          basePath="/stock"
          params={{ q, stock: stockFilter }}
          paramKey="category"
        />
        <FilterChips
          options={[
            { value: "", label: "All stock", count: allRows.length },
            { value: "low", label: "Low (1-5)", count: lowStock },
            { value: "out", label: "Out", count: outOfStock },
          ]}
          value={stockFilter}
          basePath="/stock"
          params={{ q, category }}
          paramKey="stock"
        />
      </div>

      <form className="toolbar" action="/stock">
        <input className="input" name="q" placeholder="Search product or code" defaultValue={q} aria-label="Search stock" />
        {category ? <input type="hidden" name="category" value={category} /> : null}
        {stockFilter ? <input type="hidden" name="stock" value={stockFilter} /> : null}
        <button className="btn ghost" type="submit">Search</button>
        {q || category || stockFilter ? <Link className="btn ghost" href="/stock">Clear</Link> : null}
      </form>

      <div className="split-layout">
        <div className="card table-card">
          <table className="table-stock">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>UoM</th>
                <th className="num">Quantity</th>
                <th className="num">Unit cost</th>
                <th className="num">Value</th>
                <th>Last movement</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.code}>
                  <td>
                    <div>{clean(row.name)}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{clean(row.code)}</div>
                  </td>
                  <td><span className="category-pill">{row.category}</span></td>
                  <td>{clean(row.uom) || "-"}</td>
                  <td className="num">
                    <strong className={Number(row.quantity) <= 0 ? "value-neg" : Number(row.quantity) <= 5 ? "value-warn" : ""}>{row.quantity}</strong>
                  </td>
                  <td className="num">{money(row.unit_price)}</td>
                  <td className="num">{money(row.value)}</td>
                  <td className="muted">{row.last_movement ? dateTime(row.last_movement) : "-"}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr><td colSpan={7}><div className="empty">No stock rows matched this filter.</div></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <StockAddForm />
      </div>

      <Pagination
        page={currentPage}
        pages={pages}
        count={rows.length}
        basePath="/stock"
        params={{ q, category, stock: stockFilter }}
      />

      <div className="card table-card section-gap">
        <div className="card-heading">
          <h2 className="card-title">Recent movements</h2>
        </div>
        <table className="table-movements">
          <thead>
            <tr>
              <th>When</th>
              <th>Product</th>
              <th>Kind</th>
              <th className="num">Change</th>
              <th className="num">Unit price</th>
              <th>Note</th>
              <th>By</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((row) => (
              <tr key={row.id}>
                <td className="muted">{dateTime(row.occurred_at)}</td>
                <td className="code">{clean(row.product_code)}</td>
                <td>{String(row.kind || "").replace(/_/g, " ")}</td>
                <td className={`num ${row.quantity_delta >= 0 ? "value-pos" : "value-neg"}`}>
                  {row.quantity_delta > 0 ? "+" : ""}{row.quantity_delta}
                </td>
                <td className="num">{money(row.unit_price)}</td>
                <td className="muted">{clean(row.note) || clean(row.reference) || "-"}</td>
                <td className="muted">{clean(row.by_user) || "-"}</td>
              </tr>
            ))}
            {!movements.length ? (
              <tr><td colSpan={7}><div className="empty">No movements yet.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
