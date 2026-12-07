import Link from "next/link";
import { notFound } from "next/navigation";

import Badge from "../../../../components/Badge";
import RemoteImage from "../../../../components/RemoteImage";
import { apiFetch } from "../../../../lib/api";
import { assetUrl, clean, dateTime, money, qty, shortDate } from "../../../../lib/format";

export const dynamic = "force-dynamic";

export default async function SaleDetailPage({ params }) {
  const { id } = await params;
  const { data, error } = await apiFetch(`/sales/${id}`);
  if (error || !data) notFound();

  const items = data.items || [];
  const payments = data.payments || [];
  const costs = data.costs || [];

  return (
    <>
      <div className="crumbs">
        <Link href="/sales">Sales</Link> / {data.code}
      </div>

      <div className="readonly-banner">
        Sales and payment entry are disabled in the web admin. This invoice is read-only.
      </div>

      <div className="detail-head">
        <div>
          <h1>{data.code}</h1>
          <p className="subtitle">
            {shortDate(data.issued_at)} - {data.consignee || "Walk-in customer"}
          </p>
        </div>
        <div className="pill-row">
          <Badge status={data.has_credit ? "pending" : data.is_completed ? "settled" : "approved"} />
          {data.is_big_order ? <span className="badge blue">Big order</span> : null}
          {data.job_stage ? <span className="badge blue">{data.job_stage}</span> : null}
          {data.station ? <span className="badge grey">{data.station}</span> : null}
        </div>
      </div>

      <div className="detail-grid">
        <div className="stack">
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "18px 22px 0" }}>
              <h2 className="card-title">Products</h2>
            </div>
            {items.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Code</th>
                    <th className="num">Qty</th>
                    <th className="num">Unit</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={`${item.product_code}-${index}`}>
                      <td>{clean(item.name) || "-"}</td>
                      <td className="muted code">{clean(item.product_code)}</td>
                      <td className="num">{qty(item.quantity)}</td>
                      <td className="num">{money(item.unit_price)}</td>
                      <td className="num">{money(item.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">No product lines were synced for this invoice.</div>
            )}
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "18px 22px 0" }}>
              <h2 className="card-title">Payments</h2>
            </div>
            {payments.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Method</th>
                    <th>PayProof</th>
                    <th>Bank screenshot</th>
                    <th>Status</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.public_id}>
                      <td className="muted">{dateTime(payment.received_at)}</td>
                      <td>{payment.kind === "bank" ? "Bank transfer" : "Cash"}</td>
                      <td>{payment.proof ? `#${payment.proof}` : "-"}</td>
                      <td>
                        {payment.kind === "bank" && (payment.proof_image_url || payment.proof_transaction_image_url) ? (
                          <a href={assetUrl(payment.proof_image_url || payment.proof_transaction_image_url)} target="_blank" rel="noreferrer">
                            <img className="thumb" src={assetUrl(payment.proof_image_url || payment.proof_transaction_image_url)} alt={`PayProof ${payment.proof || ""}`} loading="lazy" />
                          </a>
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                      <td><Badge status={payment.status} /></td>
                      <td className="num">{money(payment.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">No payment lines recorded.</div>
            )}
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "18px 22px 0" }}>
              <h2 className="card-title">Product costs</h2>
            </div>
            {costs.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Cost</th>
                    <th>Type</th>
                    <th className="num">Qty</th>
                    <th className="num">Unit</th>
                    <th className="num">Total</th>
                    <th>Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  {costs.map((cost, index) => (
                    <tr key={`${cost.name}-${index}`}>
                      <td>{clean(cost.name)}</td>
                      <td>
                        <span className={`badge ${cost.cost_status === "draft" ? "pending" : cost.cost_type === "automatic" ? "blue" : "grey"}`}>
                          {cost.cost_status === "draft" ? "Draft" : cost.cost_type === "automatic" ? "Automatic" : cost.cost_type === "staged" ? "Staged" : cost.cost_type === "bonus" ? "Bonus" : "Preferential"}
                        </span>
                      </td>
                      <td className="num">{cost.quantity ?? 1}</td>
                      <td className="num">{money(cost.unit_amount ?? cost.amount)}</td>
                      <td className="num">{money(cost.amount)}</td>
                      <td className="muted">{dateTime(cost.posted_at || cost.paid_at)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={5} className="muted">Total costs</td>
                    <td className="num code">{money(data.cost_total)}</td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <div className="empty">No outside costs on this sale.</div>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <h2 className="card-title">Totals</h2>
            <div className="totals">
              <div className="row">
                <span className="muted">Grand total</span>
                <span className="code">{money(data.grand_total)}</span>
              </div>
              <div className="row">
                <span className="muted">Paid</span>
                <span className="code">{money(data.received_amount)}</span>
              </div>
              <div className="row">
                <span className="muted">Remaining</span>
                <span className="code">{money(data.remaining)}</span>
              </div>
              <div className="row">
                <span className="muted">Product costs</span>
                <span className="code">{money(data.cost_total)}</span>
              </div>
              {Number(data.draft_cost_total || 0) > 0 ? (
                <div className="row">
                  <span className="muted">Staged costs (not recorded)</span>
                  <span className="code">{money(data.draft_cost_total)}</span>
                </div>
              ) : null}
              {data.is_big_order ? (
                <div className="row">
                  <span className="muted">Big-order minimum</span>
                  <span className="code">{money((Number(data.grand_total) * Number(data.min_deposit_percent || 20)) / 100)} ({data.min_deposit_percent}%)</span>
                </div>
              ) : null}
              {Number(data.photo_count || 0) > 0 ? (
                <div className="row">
                  <span className="muted">Photos recorded</span>
                  <span className="code">{data.photo_count}</span>
                </div>
              ) : null}
              <div className="row total">
                <span>Cash after costs</span>
                <span>{money(Number(data.received_amount) - Number(data.cost_total))}</span>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">Customer</h2>
            {data.customer_detail ? (
              <dl className="def-list">
                <dt>Name</dt>
                <dd>{clean(data.customer_detail.name)}</dd>
                <dt>Phone</dt>
                <dd>{clean(data.customer_detail.phone) || "-"}</dd>
                <dt>Email</dt>
                <dd>{clean(data.customer_detail.email) || "-"}</dd>
                <dt>Address</dt>
                <dd>{clean(data.customer_detail.address) || "-"}</dd>
                <dt>TIN</dt>
                <dd>{clean(data.customer_detail.tin) || "-"}</dd>
              </dl>
            ) : (
              <p className="note">{clean(data.consignee) || "No customer linked to this invoice."}</p>
            )}
            {data.remark ? <p className="note" style={{ marginTop: 14 }}>{clean(data.remark)}</p> : null}
          </div>

          {data.photo ? (
            <div className="card photo-card">
              <h2 className="card-title">Photo</h2>
              <a href={assetUrl(data.photo)} target="_blank" rel="noreferrer">
                <RemoteImage src={assetUrl(data.photo)} alt={data.code} />
              </a>
              <p className="note" style={{ marginTop: 10 }}>Click to open full size.</p>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
