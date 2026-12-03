import BatchForm from "../../../components/BatchForm";
import { apiFetch } from "../../../lib/api";
import { clean, money, shortDate } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function BatchesPage() {
  const { data } = await apiFetch("/batches?page_size=50");
  const rows = data?.results || [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Batches</h1>
          <p className="subtitle">New batches raise stock on the shop PC exactly like the desktop "Add Batch" screen.</p>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 380px", gap: 18, alignItems: "start" }}>
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Batch</th>
                <th>Expiry</th>
                <th className="num">Cost price</th>
                <th className="num">Selling price</th>
                <th className="num">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="code">{clean(row.product_code)}</td>
                  <td>{clean(row.batch)}</td>
                  <td className="muted">{row.expiry ? shortDate(row.expiry) : "-"}</td>
                  <td className="num">{money(row.cost_price)}</td>
                  <td className="num">{money(row.selling_price)}</td>
                  <td className="num">{row.quantity}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr><td colSpan={6}><div className="empty">No batches recorded.</div></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <BatchForm />
      </div>
    </>
  );
}
