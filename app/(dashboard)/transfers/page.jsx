import Link from "next/link";

import Badge from "../../../components/Badge";
import Pagination from "../../../components/Pagination";
import { apiFetch } from "../../../lib/api";
import { API_URL } from "../../../lib/config";
import { assetUrl, dateTime, money, windowStart } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function TransfersPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const status = params?.status || "";

  const query = new URLSearchParams({ page: String(page), page_size: "20" });
  if (status) query.set("status", status);

  const { data } = await apiFetch(`/transfers?${query.toString()}`);
  const result = data || { results: [], count: 0, pages: 1 };
  const rows = result.results || [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Cash transfers</h1>
          <p className="subtitle">
            Each window starts where the previous one closed. Approve the deposit slips here or from Telegram.
          </p>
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
                <th>Window</th>
                <th className="num">Cash in</th>
                <th className="num">Costs</th>
                <th className="num">Transferred</th>
                <th className="num">Left</th>
                <th>Receipt</th>
                <th>PayProof image</th>
                <th>PayProof</th>
                <th>Status</th>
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
                  <td className="num">{money(row.balance_after)}</td>
                  <td>
                    {row.receipt ? (
                      <a href={`${API_URL}${row.receipt}`} target="_blank" rel="noreferrer">
                        <img className="thumb" src={`${API_URL}${row.receipt}`} alt="receipt" loading="lazy" />
                      </a>
                    ) : (
                      <span className="muted">-</span>
                    )}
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
