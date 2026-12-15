import Link from "next/link";
import { notFound } from "next/navigation";

import Badge from "../../../../components/Badge";
import RemoteImage from "../../../../components/RemoteImage";
import TransferApproval from "../../../../components/TransferApproval";
import { apiFetch } from "../../../../lib/api";
import { assetUrl, clean, dateTime, money, shortDate, windowStart } from "../../../../lib/format";

export const dynamic = "force-dynamic";

export default async function TransferDetailPage({ params }) {
  const { id } = await params;
  const { data, error } = await apiFetch(`/transfers/${id}`);
  if (error || !data) notFound();

  const entries = data.entries || [];
  const proof = data.proof_detail;
  const duplicateInfo = data.duplicate_info || null;
  const duplicateMatches = duplicateInfo?.matches?.length ? duplicateInfo.matches : (data.duplicate_transfers || []);

  return (
    <>
      <div className="crumbs">
        <Link href="/transfers">Cash transfers</Link> / #{data.id}
      </div>

      <div className="detail-head">
        <div>
          <h1>Transfer #{data.id}</h1>
          <p className="subtitle">
            {windowStart(data.from_date)} - {dateTime(data.to_date)} - submitted by {clean(data.submitted_by) || "unknown"}
          </p>
        </div>
        <div className="pill-row">
          {data.proof_status ? <Badge status={data.proof_status} /> : null}
          <Badge status={data.status === "pending" && data.proof_status === "verified" ? "verified" : data.status} />
          {data.submitted_via === "employee_web" ? <span className="badge blue">Employee web</span> : null}
        </div>
      </div>

      {duplicateMatches.length ? (
        <div className="duplicate-banner" style={{ marginBottom: 16 }}>
          <div>
            <span className="badge red" style={{ marginRight: 8 }}>
              {duplicateInfo?.level === "duplicate" ? "Duplicate" : "Check duplicate"}
            </span>
            <strong>
              {duplicateInfo?.level === "duplicate"
                ? "Duplicate Buna transaction ID detected - please see the details."
                : "Same Buna transaction ID found, but the amount or details differ - please see the details."}
            </strong>
          </div>
          {duplicateInfo?.message ? <div style={{ marginTop: 6 }}>{duplicateInfo.message}</div> : null}
          <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
            {duplicateMatches.map((other) => (
              <li key={other.id} style={{ marginTop: 4 }}>
                <Link href={`/transfers/${other.id}`}>Transfer #{other.id}</Link>
                {` - ${money(other.amount)} ETB - ${other.status}`}
                {other.created_at ? ` - ${shortDate(other.created_at)}` : ""}
                {other.receipt_transaction_id ? ` - ID ${other.receipt_transaction_id}` : ""}
                {other.mismatched_fields?.length ? ` - different: ${other.mismatched_fields.join(", ")}` : ""}
                {other.matched_fields?.length ? ` - matches: ${other.matched_fields.join(", ")}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="detail-grid">
        <div className="stack">
          <div className="card">
            <h2 className="card-title">How this transfer was calculated</h2>
            <div className="totals">
              <div className="row"><span className="muted">Opening balance</span><span className="code">{money(data.opening_balance)}</span></div>
              <div className="row"><span className="muted">Cash collected</span><span className="code">{money(data.cash_in)}</span></div>
              <div className="row"><span className="muted">Product costs</span><span className="code">{money(data.costs)}</span></div>
              <div className="row"><span className="muted">Available before transfer</span><span className={`code ${Number(data.available_before || 0) < 0 ? "value-neg" : ""}`}>{money(data.available_before)}</span></div>
              <div className="row total"><span>Transfer cash</span><span>{money(data.amount)}</span></div>
              <div className="row"><span className="muted">After transfer</span><span className={`code ${Number(data.balance_after || 0) < 0 ? "value-neg" : ""}`}>{money(data.balance_after)}</span></div>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "18px 22px 0" }}>
              <h2 className="card-title">Previous transfers</h2>
            </div>
            {data.history?.length ? (
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Cash period covered</th>
                    <th className="num">Transfer cash</th>
                    <th className="num">After transfer</th>
                    <th>Approval status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.history.map((item) => (
                    <tr key={item.id}>
                      <td className="code"><Link href={`/transfers/${item.id}`}>#{item.id}</Link></td>
                      <td className="muted">{shortDate(item.from_date)} - {shortDate(item.to_date)}</td>
                      <td className="num">{money(item.amount)}</td>
                      <td className="num">{money(item.balance_after)}</td>
                      <td><Badge status={item.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">This is the first transfer.</div>
            )}
          </div>

          <div className="card">
            <h2 className="card-title">Cash entries</h2>
            {entries.length ? (
              <div className="timeline">
                {entries.map((entry, index) => (
                  <div className="timeline-item" key={index}>
                    <span className="when">{dateTime(entry.date)}</span>
                    <span>
                      {entry.kind.replace(/_/g, " ")} - {money(entry.amount)} ETB
                      {entry.note ? <span className="muted"> - {clean(entry.note)}</span> : null}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty">No ledger entries for this transfer.</div>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <h2 className="card-title">Approval</h2>
            <dl className="def-list">
              <dt>Status</dt>
              <dd><Badge status={data.status} /></dd>
              <dt>Approved by</dt>
              <dd>{clean(data.approved_by) || "-"}</dd>
              <dt>Approved at</dt>
              <dd>{data.approved_at ? dateTime(data.approved_at) : "-"}</dd>
            </dl>
            <div style={{ marginTop: 16 }}>
              <TransferApproval data={data} />
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">PayProof receipt</h2>
            {proof && proof.status !== "verified" ? (
              <div className="readonly-banner" style={{ marginTop: 0 }}>
                PayProof status: {proof.status}. This transfer needs manual approval by the admin.
              </div>
            ) : null}
            {proof ? (
              <>
              <dl className="def-list">
                <dt>Receipt</dt>
                <dd>#{proof.payproof_id}</dd>
                <dt>Status</dt>
                <dd><Badge status={proof.status} /></dd>
                <dt>Amount</dt>
                <dd>{proof.amount !== null ? money(proof.amount) : "-"}</dd>
                <dt>Bank</dt>
                <dd>{clean(proof.bank) || "-"}</dd>
                <dt>Reference</dt>
                <dd className="code">{clean(proof.reference) || "-"}</dd>
                <dt>Verified at</dt>
                <dd>{proof.verified_at ? dateTime(proof.verified_at) : "-"}</dd>
                <dt>Message</dt>
                <dd className="note">{clean(proof.message) || "-"}</dd>
              </dl>
              {(proof.image_url || proof.transaction_image_url || proof.images?.length) ? (
                <div className="photo-grid" style={{ marginTop: 14 }}>
                  {(proof.images?.length ? proof.images.map((image) => image.image_url) : [proof.image_url || proof.transaction_image_url]).filter(Boolean).map((url, index) => (
                    <a key={`${url}-${index}`} href={assetUrl(url)} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="thumb" src={assetUrl(url)} alt={`PayProof ${proof.payproof_id} image ${index + 1}`} loading="lazy" />
                    </a>
                  ))}
                </div>
              ) : null}
              </>
            ) : (
              <p className="note">No PayProof receipt is attached to this transfer.</p>
            )}
          </div>

          {data.receipt_transaction_id || data.receipt_amount !== null ? (
            <div className="card">
              <h2 className="card-title">Buna Bank receipt reading</h2>
              <dl className="def-list">
                <dt>Transaction ID</dt>
                <dd className="code">{clean(data.receipt_transaction_id) || "-"}</dd>
                <dt>AI amount</dt>
                <dd>{data.receipt_amount !== null && data.receipt_amount !== undefined ? money(data.receipt_amount) : "-"}</dd>
                <dt>Receipt date</dt>
                <dd>{data.receipt_date ? shortDate(data.receipt_date) : "-"}</dd>
                <dt>AI status</dt>
                <dd><span className={`badge ${data.receipt_ai_status === "mismatch" ? "amber" : data.receipt_ai_status === "matched" ? "green" : "grey"}`}>{data.receipt_ai_status || "manual review"}</span></dd>
                <dt>Confidence</dt>
                <dd>{data.receipt_ai_confidence !== null && data.receipt_ai_confidence !== undefined ? `${Math.round(Number(data.receipt_ai_confidence) * 100)}%` : "-"}</dd>
              </dl>
            </div>
          ) : null}

          {data.receipt || proof?.receipt ? (
            <div className="card photo-card">
              <h2 className="card-title">Deposit slip</h2>
              <a href={assetUrl(data.receipt || proof.receipt)} target="_blank" rel="noreferrer">
                <RemoteImage src={assetUrl(data.receipt || proof.receipt)} alt={`Transfer ${data.id}`} lazy={false} />
              </a>
              <p className="note" style={{ marginTop: 10 }}>Click to open full size.</p>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
