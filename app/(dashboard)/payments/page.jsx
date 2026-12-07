import Link from "next/link";

import Badge from "../../../components/Badge";
import RowLink from "../../../components/RowLink";
import Pagination from "../../../components/Pagination";
import { apiFetch } from "../../../lib/api";
import { assetUrl, dateTime, money } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function PaymentsPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const q = params?.q || "";
  const kind = params?.kind || "";

  const query = new URLSearchParams({ page: String(page), page_size: "25" });
  if (q) query.set("q", q);
  if (kind) query.set("kind", kind);

  const [{ data }, { data: proofsData }] = await Promise.all([
    apiFetch(`/payments?${query.toString()}`),
    apiFetch("/proofs?unlinked=1&page_size=10"),
  ]);
  const result = data || { results: [], count: 0, pages: 1 };
  const rows = result.results || [];
  const proofs = proofsData?.results || [];
  const total = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Payments & proofs</h1>
          <p className="subtitle">
            Cash and bank lines recorded on the shop PC, with the PayProof receipt behind each bank transfer.
          </p>
        </div>
      </div>

      <form className="toolbar" action="/payments">
        <input className="input" name="q" placeholder="Invoice number" defaultValue={q} />
        <select className="input small" name="kind" defaultValue={kind} style={{ width: 160 }}>
          <option value="">All methods</option>
          <option value="cash">Cash</option>
          <option value="bank">Bank transfer</option>
        </select>
        <button className="btn ghost" type="submit">Filter</button>
        <span className="muted" style={{ marginLeft: "auto" }}>This page: {money(total)} ETB</span>
      </form>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {rows.length ? (
          <table className="clickable">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Received</th>
                <th>Method</th>
                <th className="num">Amount</th>
                <th>Proof</th>
                <th>Bank screenshot</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <RowLink key={row.public_id} href={row.voucher_public_id ? `/sales/${row.voucher_public_id}` : "/payments"}>
                  <td className="code">
                    {row.voucher_public_id ? (
                      <Link href={`/sales/${row.voucher_public_id}`}>{row.voucher_code}</Link>
                    ) : (
                      row.voucher_code
                    )}
                  </td>
                  <td className="muted">{dateTime(row.received_at)}</td>
                  <td>{row.kind === "bank" ? "Bank transfer" : "Cash"}</td>
                  <td className="num">{money(row.amount)}</td>
                  <td>{row.proof ? `#${row.proof}` : <span className="muted">-</span>}</td>
                  <td>
                    {row.kind === "bank" && (row.proof_image_url || row.proof_transaction_image_url) ? (
                      <a href={assetUrl(row.proof_image_url || row.proof_transaction_image_url)} target="_blank" rel="noreferrer">
                        <img className="thumb" src={assetUrl(row.proof_image_url || row.proof_transaction_image_url)} alt={`PayProof ${row.proof || ""}`} loading="lazy" />
                      </a>
                    ) : (
                      <span className="muted">-</span>
                    )}
                  </td>
                  <td><Badge status={row.status} /></td>
                </RowLink>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No payments matched.</div>
        )}
      </div>

      <div className="card" style={{ marginTop: 18, padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "18px 22px 0" }}>
          <h2 className="card-title">Unconnected PayProof receipts</h2>
          <p className="note">Receipts the shop PC can still connect to a pending bank line. Connection is done on the shop PC.</p>
        </div>
        {proofs.length ? (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>PayProof ID</th>
                <th>Bank</th>
                <th>Reference</th>
                <th className="num">Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {proofs.map((proof) => (
                <tr key={proof.payproof_id}>
                  <td className="muted">{dateTime(proof.verified_at || proof.transaction_date || proof.created_at)}</td>
                  <td>#{proof.payproof_id}</td>
                  <td>{proof.bank || "-"}</td>
                  <td className="code">{proof.reference || "-"}</td>
                  <td className="num">{proof.amount == null ? "-" : money(proof.amount)}</td>
                  <td><Badge status={proof.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No unconnected PayProof receipts.</div>
        )}
      </div>

      <Pagination page={result.page} pages={result.pages} count={result.count} basePath="/payments" params={{ q, kind }} />
    </>
  );
}
