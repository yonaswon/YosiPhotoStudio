import Pagination from "../../../components/Pagination";
import { apiFetch } from "../../../lib/api";
import { clean, dateTime, money } from "../../../lib/format";

export const dynamic = "force-dynamic";

function groupProducts(products) {
  const groups = new Map();
  for (const product of products) {
    const key = clean(product.category) || "Uncategorized";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(product);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export default async function MovementsPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const product = params?.product_code || "";
  const kind = params?.kind || "";
  const query = new URLSearchParams({ page: String(page), page_size: "50" });
  if (product) query.set("product_code", product);
  if (kind) query.set("kind", kind);

  const [{ data }, { data: productsData }] = await Promise.all([
    apiFetch(`/stock/movements?${query.toString()}`),
    apiFetch("/products?all=1"),
  ]);
  const result = data || { results: [], count: 0, pages: 1 };
  const productByCode = new Map((productsData?.results || []).map((item) => [item.code, item]));
  const groups = groupProducts(productsData?.results || []);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Stock movements</h1>
          <p className="subtitle">Every stock transaction recorded on the server, with its product category.</p>
        </div>
      </div>

      <form className="toolbar" action="/movements">
        <select className="input" name="product_code" defaultValue={product}>
          <option value="">All products</option>
          {groups.map(([category, items]) => (
            <optgroup key={category} label={category}>
              {items.map((item) => (
                <option key={item.code} value={item.code}>{clean(item.name)} ({item.code})</option>
              ))}
            </optgroup>
          ))}
        </select>
        <select className="input" name="kind" defaultValue={kind}>
          <option value="">All kinds</option>
          <option value="purchase">Purchase</option>
          <option value="batch">Batch</option>
          <option value="sale">Sale</option>
          <option value="correction">Correction</option>
        </select>
        <button className="btn ghost" type="submit">Filter</button>
      </form>

      <div className="card table-card">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Product</th>
              <th>Category</th>
              <th>Kind</th>
              <th className="num">Change</th>
              <th className="num">Unit price</th>
              <th>Reference / note</th>
              <th>By</th>
            </tr>
          </thead>
          <tbody>
            {(result.results || []).map((row) => {
              const item = productByCode.get(row.product_code);
              return (
                <tr key={row.id}>
                  <td className="muted">{dateTime(row.occurred_at)}</td>
                  <td>
                    <div className="code">{clean(row.product_code)}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{clean(item?.name)}</div>
                  </td>
                  <td><span className="category-pill">{clean(item?.category) || "Uncategorized"}</span></td>
                  <td>{String(row.kind || "").replace(/_/g, " ")}</td>
                  <td className={`num ${row.quantity_delta >= 0 ? "value-pos" : "value-neg"}`}>
                    {row.quantity_delta > 0 ? "+" : ""}{row.quantity_delta}
                  </td>
                  <td className="num">{money(row.unit_price)}</td>
                  <td className="muted">{clean(row.note) || clean(row.reference) || "-"}</td>
                  <td className="muted">{clean(row.by_user) || "-"}</td>
                </tr>
              );
            })}
            {!result.results?.length ? (
              <tr><td colSpan={8}><div className="empty">No movements matched.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Pagination
        page={result.page}
        pages={result.pages}
        count={result.count}
        basePath="/movements"
        params={{ product_code: product, kind }}
      />
    </>
  );
}
