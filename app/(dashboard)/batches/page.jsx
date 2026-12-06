import BatchForm from "../../../components/BatchForm";
import FilterChips from "../../../components/FilterChips";
import Pagination from "../../../components/Pagination";
import { apiFetch } from "../../../lib/api";
import { clean, money, shortDate } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function BatchesPage({ searchParams }) {
  const params = await searchParams;
  const page = Math.max(1, Number(params?.page || 1));
  const category = params?.category || "";
  const [{ data }, { data: productsData }] = await Promise.all([
    apiFetch("/batches?page_size=100"),
    apiFetch("/products?all=1"),
  ]);
  const productByCode = new Map((productsData?.results || []).map((product) => [product.code, product]));
  const allRows = (data?.results || []).map((row) => ({
    ...row,
    category: clean(productByCode.get(row.product_code)?.category) || "Uncategorized",
  }));

  const categoryCounts = new Map();
  for (const row of allRows) categoryCounts.set(row.category, (categoryCounts.get(row.category) || 0) + 1);
  const categoryOptions = [
    { value: "", label: "All categories", count: allRows.length },
    ...[...categoryCounts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, count]) => ({ value: name, label: name, count })),
  ];
  const rows = category ? allRows.filter((row) => row.category === category) : allRows;
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visibleRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Batches</h1>
          <p className="subtitle">New batches raise stock on the shop PC. {rows.length} of {allRows.length} batch row(s) shown.</p>
        </div>
      </div>

      <FilterChips
        options={categoryOptions}
        value={category}
        basePath="/batches"
        paramKey="category"
        className="category-filter"
      />

      <div className="split-layout">
        <div className="card table-card">
          <table className="table-batches">
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Batch</th>
                <th>Expiry</th>
                <th className="num">Cost price</th>
                <th className="num">Selling price</th>
                <th className="num">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="code">{clean(row.product_code)}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{clean(productByCode.get(row.product_code)?.name)}</div>
                  </td>
                  <td><span className="category-pill">{row.category}</span></td>
                  <td>{clean(row.batch)}</td>
                  <td className="muted">{row.expiry ? shortDate(row.expiry) : "-"}</td>
                  <td className="num">{money(row.cost_price)}</td>
                  <td className="num">{money(row.selling_price)}</td>
                  <td className="num">{row.quantity}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr><td colSpan={7}><div className="empty">No batches in this category.</div></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <BatchForm />
      </div>

      <Pagination
        page={currentPage}
        pages={pages}
        count={rows.length}
        basePath="/batches"
        params={{ category }}
      />
    </>
  );
}
