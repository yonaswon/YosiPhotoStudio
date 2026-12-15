import Link from "next/link";

import Badge from "../../../components/Badge";
import Pagination from "../../../components/Pagination";
import { apiFetch } from "../../../lib/api";
import { assetUrl, clean, dateTime, money, shortDate, windowStart } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function TransfersPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const status = params?.status || "";

  const query = new URLSearchParams({ page: String(page), page_size: "20" });
  if (status) query.set("status", status);

  const [{ data }, { data: summary }] = await Promise.all([
    apiFetch(`/transfers?${query.toString()}`),
    apiFetch("/transfers/summary"),
  ]);
  const result = data || { results: [], count: 0, pages: 1 };
  const rows = result.results || [];
  const last = summary?.last_transfer;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Cash transfers</h1>
          <p className="subtitle">
            Each row shows the cash counted for one period, the cash transferred to the admin, and the cash left after the transfer. Cash on hand drops only after approval.
          </p>
        </div>
        <Link className="btn ghost" href="/employee/transfers">Employee transfer portal</Link>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="stat-label">Cash available</div>
          <div className={`stat-value ${Number(summary?.available || 0) < 0 ? "value-neg" : ""}`}>{money(summary?.available)}</div>
          <div className="stat-hint">Opening {money(summary?.opening_balance)}</div>
        </div>
        <div className="card">
          <div className="stat-label">Cash in / costs</div>
          <div className="stat-value">{money(summary?.cash_in)}</div>
          <div className="stat-hint">Costs {money(summary?.costs)}</div>
        </div>
        <div className="card">
          <div className="stat-label">Pending approval</div>
          <div className="stat-value">{summary?.pending_count || 0}</div>
          <div className="stat-hint">Cash on hand changes only after approval</div>
        </div>
        <div className="card">
          <div className="stat-label">Last transfer</div>
          <div className="stat-value">{last ? money(last.amount) : "-"}</div>
          <div className="stat-hint">{last ? `${shortDate(last.to_date)} · ${last.status}` : "No transfer yet"}</div>
        </div>
      </div>

      <div className="toolbar">
        {[
          { key: "", label: "All" },
          { key: "pending", label: "Pending" },
          { key: "manual_review", label: "Manual review" },
          { key: "approved", label: "Approved" },
          { key: "rejected", label: "Rejected" },
        ].map((filter) => (
          <Link
            key={filter.key || "all"}
            href={filter.key ? `/transfers?status=${filter.key}` : "/transfers"}
            className={`chip ${status === filter.key ? "active" : ""}`}
          >
            {filter.label}
          </Link>
        ))}
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {rows.length ? (
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Cash period covered</th>
                <th className="num">Cash in</th>
                <th className="num">Costs</th>
                <th className="num">Transfer cash</th>
                <th className="num">After transfer</th>
                <th>Receipt</th>
                <th>Submitted by</th>
                <th>Buna transaction ID / AI</th>
                <th>PayProof image</th>
                <th>PayProof</th>
                <th>Approval status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.public_id}>
                  <td className="code">
                    <Link href={`/transfers/${row.id}`}>#{row.id}</Link>
                  </td>
                  <td className="muted">{windowStart(row.from_date)} - {dateTime(row.to_date)}</td>
                  <td className="num">{money(row.cash_in)}</td>
                  <td className="num">{money(row.costs)}</td>
                  <td className="num code">{money(row.amount)}</td>
                  <td className={`num ${Number(row.balance_after || 0) < 0 ? "value-neg" : ""}`}>{money(row.balance_after)}</td>
                  <td>
                    {row.receipt ? (
                      <a href={assetUrl(row.receipt)} target="_blank" rel="noreferrer">
                        <img className="thumb" src={assetUrl(row.receipt)} alt="receipt" loading="lazy" />
                      </a>
                    ) : (
                      <span className="muted">-</span>
                    )}
                  </td>
                  <td>{clean(row.submitted_by) || "-"}</td>
                  <td className="code">
                    {clean(row.receipt_transaction_id) || "-"}
                    {row.receipt_ai_status ? <div className="badge grey" style={{ marginTop: 4 }}>{row.receipt_ai_status}</div> : null}
                    {row.duplicate_transaction ? (
                      <div className="badge red" style={{ marginTop: 4 }}>
                        {row.duplicate_level === "duplicate" ? "Duplicate - see details" : "Check duplicate - see details"}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    {row.proof_image_url || row.proof_transaction_image_url ? (
                      <a href={assetUrl(row.proof_image_url || row.proof_transaction_image_url)} target="_blank" rel="noreferrer">
                        <img className="thumb" src={assetUrl(row.proof_image_url || row.proof_transaction_image_url)} alt={`PayProof ${row.proof || ""}`} loading="lazy" />
                      </a>
                    ) : (
                      <span className="muted">-</span>
                    )}
                  </td>
                  <td>{row.proof_status ? <Badge status={row.proof_status} /> : <span className="muted">-</span>}</td>
                  <td><Badge status={row.status === "pending" && row.proof_status === "verified" ? "verified" : row.status} /></td>
                  <td className="num">
                    <Link className="btn small ghost" href={`/transfers/${row.id}`}>Open</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No transfer matched.</div>
        )}
      </div>

      <Pagination page={result.page} pages={result.pages} count={result.count} basePath="/transfers" params={{ status }} />
    </>
  );
}
