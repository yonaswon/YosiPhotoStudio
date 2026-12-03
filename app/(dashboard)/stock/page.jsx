import StockAddForm from "../../../components/StockAddForm";
import { apiFetch } from "../../../lib/api";
import { clean, dateTime, money } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function StockPage() {
  const [{ data: stockData }, { data: movementData }] = await Promise.all([
    apiFetch("/stock"),
    apiFetch("/stock/movements?page_size=25"),
  ]);
  const rows = stockData?.results || [];
  const movements = movementData?.results || [];
  const totalValue = rows.reduce((sum, row) => sum + Number(row.value || 0), 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Stock</h1>
          <p className="subtitle">
            {rows.length} product(s) · stock value {money(totalValue)} ETB · every change is sent to the shop PC.
          </p>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 380px", gap: 18, alignItems: "start" }}>
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>UoM</th>
                <th className="num">Quantity</th>
                <th className="num">Unit cost</th>
                <th className="num">Value</th>
                <th>Last movement</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.code}>
                  <td>
                    <div>{clean(row.name)}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{clean(row.code)}</div>
                  </td>
                  <td>{clean(row.uom) || "-"}</td>
                  <td className="num">
                    <strong className={row.quantity > 0 ? "" : "value-neg"}>{row.quantity}</strong>
                  </td>
                  <td className="num">{money(row.unit_price)}</td>
                  <td className="num">{money(row.value)}</td>
                  <td className="muted">{row.last_movement ? dateTime(row.last_movement) : "-"}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr><td colSpan={6}><div className="empty">No products yet.</div></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <StockAddForm />
      </div>

      <div className="card" style={{ marginTop: 18, padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "16px 18px 8px" }}>
          <h2 className="card-title" style={{ margin: 0 }}>Recent movements</h2>
        </div>
        <table>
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
