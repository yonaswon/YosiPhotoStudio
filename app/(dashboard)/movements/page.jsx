import Pagination from "../../../components/Pagination";
import { apiFetch } from "../../../lib/api";
import { clean, dateTime, money } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function MovementsPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const product = params?.product_code || "";
  const kind = params?.kind || "";
  const query = new URLSearchParams({ page: String(page), page_size: "50" });
  if (product) query.set("product_code", product);
  if (kind) query.set("kind", kind);
  const { data } = await apiFetch(`/stock/movements?${query.toString()}`);
  const result = data || { results: [], count: 0, pages: 1 };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Stock movements</h1>
          <p className="subtitle">Every stock transaction recorded on the server.</p>
        </div>
      </div>

      <form className="toolbar" action="/movements">
        <input className="input" name="product_code" placeholder="Product code" defaultValue={product} />
        <select className="input" name="kind" defaultValue={kind}>
          <option value="">All kinds</option>
          <option value="purchase">Purchase</option>
          <option value="batch">Batch</option>
          <option value="sale">Sale</option>
          <option value="correction">Correction</option>
        </select>
        <button className="btn ghost" type="submit">Filter</button>
      </form>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Product</th>
              <th>Kind</th>
              <th className="num">Change</th>
              <th className="num">Unit price</th>
              <th>Reference / note</th>
              <th>By</th>
            </tr>
          </thead>
          <tbody>
            {(result.results || []).map((row) => (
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
            {!result.results?.length ? (
              <tr><td colSpan={7}><div className="empty">No movements matched.</div></td></tr>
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
