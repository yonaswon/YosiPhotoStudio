import Link from "next/link";
import { notFound } from "next/navigation";

import { apiFetch } from "../../../../lib/api";
import { clean, money, qty, shortDate } from "../../../../lib/format";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({ params }) {
  const { code } = await params;
  const { data, error } = await apiFetch(`/products/${encodeURIComponent(code)}`);
  if (error || !data) notFound();

  return (
    <>
      <div className="crumbs">
        <Link href="/products">Products</Link> / {clean(data.code)}
      </div>

      <div className="detail-head">
        <div>
          <h1>{clean(data.name) || data.code}</h1>
          <p className="subtitle">
            {clean(data.code)} - {clean(data.category) || "no category"} - per {clean(data.uom) || "unit"}
          </p>
        </div>
        <div className="amount-big">{money(data.price)} ETB</div>
      </div>

      <div className="detail-grid">
        <div className="stack">
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "18px 22px 0" }}>
              <h2 className="card-title">Product costs</h2>
            </div>
            {data.costs?.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Cost</th>
                    <th>Active</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {data.costs.map((cost) => (
                    <tr key={cost.id}>
                      <td>{clean(cost.name)}</td>
                      <td>{cost.is_active ? "Yes" : "No"}</td>
                      <td className="num">{money(cost.amount)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={2} className="muted">Total active costs</td>
                    <td className="num code">{money(data.cost_total)}</td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <div className="empty">No costs configured for this product.</div>
            )}
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "18px 22px 0" }}>
              <h2 className="card-title">Recent sales</h2>
            </div>
            {data.sales?.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Customer</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sales.map((sale) => (
                    <tr key={sale.voucher}>
                      <td className="code">{sale.voucher}</td>
                      <td>{clean(sale.consignee) || "-"}</td>
                      <td className="muted">{shortDate(sale.issued_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">No sales recorded for this product yet.</div>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <h2 className="card-title">At a glance</h2>
            <div className="totals">
              <div className="row"><span className="muted">Sale price</span><span className="code">{money(data.price)}</span></div>
              <div className="row"><span className="muted">Costs per unit</span><span className="code">{money(data.cost_total)}</span></div>
              <div className="row total"><span>Margin per unit</span><span>{money(Number(data.price) - Number(data.cost_total))}</span></div>
              <div className="row"><span className="muted">Units sold</span><span className="code">{qty(data.sold_quantity)}</span></div>
              <div className="row"><span className="muted">Revenue</span><span className="code">{money(data.sold_revenue)}</span></div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
