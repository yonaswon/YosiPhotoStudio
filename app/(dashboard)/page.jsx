import Link from "next/link";

import Badge from "../../components/Badge";
import DashboardCards from "../../components/DashboardCards";
import RangeFilter from "../../components/RangeFilter";
import StudioStatus from "../../components/StudioStatus";
import { apiFetch } from "../../lib/api";
import { money, relativeTime, shortDate } from "../../lib/format";

export const dynamic = "force-dynamic";

export default async function OverviewPage({ searchParams }) {
  const params = await searchParams;
  const from = params?.from;
  const to = params?.to;
  const query = from ? `?from=${from}&to=${to || from}` : "";
  const { data, unauthorized } = await apiFetch(`/dashboard${query}`);
  if (unauthorized) {
    return <div className="card empty">Your session expired. Please sign in again.</div>;
  }
  const summary = data || {};
  const totals = summary.range_totals || {};
  const proofs = summary.proofs || {};
  const counts = summary.counts || {};
  const range = summary.range || {};
  const rangeText = range.from === range.to ? shortDate(range.from) : `${shortDate(range.from)} - ${shortDate(range.to)}`;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="subtitle">Everything the shop recorded, and what still needs your approval.</p>
        </div>
        <StudioStatus initial={summary.stations || []} />
      </div>

      <div className="quick-actions" aria-label="Quick actions">
        <Link className="quick-action" href="/products">Products</Link>
        <Link className="quick-action" href="/stock?stock=low">Low stock</Link>
        <Link className="quick-action" href="/purchases">Purchases</Link>
        <Link className="quick-action" href="/categories">Categories</Link>
        <Link className="quick-action" href="/daily">Sales report</Link>
      </div>

      <RangeFilter />

      <DashboardCards totals={totals} counts={counts} range={range} />

      <div className="grid grid-2">
        <div className="card">
          <h2 className="card-title">Transfers waiting for approval</h2>
          {summary.pending_transfers?.length ? (
            <table>
              <thead>
                <tr>
                  <th>Amount</th>
                  <th>Cashier</th>
                  <th>Submitted</th>
                  <th>PayProof</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {summary.pending_transfers.map((transfer) => (
                  <tr key={transfer.id}>
                    <td className="num code">{money(transfer.amount)}</td>
                    <td>{transfer.submitted_by || "-"}</td>
                    <td className="muted">{shortDate(transfer.created_at)}</td>
                    <td>{transfer.proof_status ? <Badge status={transfer.proof_status} /> : <span className="muted">-</span>}</td>
                    <td><Badge status={transfer.status === "pending" && transfer.proof_status === "verified" ? "verified" : transfer.status} /></td>
                    <td className="num"><Link className="btn small ghost" href={`/transfers/${transfer.id}`}>Review</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty">No transfer is waiting. Everything is settled.</div>
          )}
        </div>

        <div className="card">
          <h2 className="card-title">Stations</h2>
          {(summary.stations || []).length ? (
            <table>
              <thead>
                <tr>
                  <th>Station</th>
                  <th>Name</th>
                  <th>Last sync</th>
                </tr>
              </thead>
              <tbody>
                {summary.stations.map((station) => (
                  <tr key={station.station_id}>
                    <td className="code">{station.station_id}</td>
                    <td>{station.name || "Shop PC"}</td>
                    <td className="num muted">{relativeTime(station.last_sync_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty">The desktop app has not synced yet.</div>
          )}

          <div className="grid grid-3" style={{ marginTop: 20 }}>
            <div>
              <div className="stat-label">Verified proofs</div>
              <div className="stat-value" style={{ fontSize: 22 }}>{proofs.verified || 0}</div>
            </div>
            <div>
              <div className="stat-label">Unused proofs</div>
              <div className="stat-value" style={{ fontSize: 22 }}>{proofs.unused || 0}</div>
            </div>
            <div>
              <div className="stat-label">Needs review</div>
              <div className="stat-value" style={{ fontSize: 22 }}>{proofs.failed || 0}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-3" style={{ marginTop: 18 }}>
        <div className="card">
          <div className="stat-label">Invoices</div>
          <div className="stat-value">{counts.vouchers || 0}</div>
        </div>
        <div className="card">
          <div className="stat-label">Customers</div>
          <div className="stat-value">{counts.customers || 0}</div>
        </div>
        <div className="card">
          <div className="stat-label">Products</div>
          <div className="stat-value">{counts.products || 0}</div>
        </div>
      </div>
    </>
  );
}
