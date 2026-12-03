import Link from "next/link";

import Badge from "../../../components/Badge";
import RowLink from "../../../components/RowLink";
import Pagination from "../../../components/Pagination";
import RangeFilter from "../../../components/RangeFilter";
import { apiFetch } from "../../../lib/api";
import { API_URL } from "../../../lib/config";
import { money, shortDate } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function SalesPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const q = params?.q || "";
  const from = params?.from;
  const to = params?.to;

  const query = new URLSearchParams({ page: String(page), page_size: "25" });
  if (q) query.set("q", q);
  if (from) {
    query.set("from", from);
    query.set("to", to || from);
  }

  const { data } = await apiFetch(`/sales?${query.toString()}`);
  const result = data || { results: [], count: 0, pages: 1 };
  const rows = result.results || [];
  const total = rows.reduce((sum, row) => sum + Number(row.grand_total || 0), 0);
  const paid = rows.reduce((sum, row) => sum + Number(row.received_amount || 0), 0);
  const { data: overview } = await apiFetch("/dashboard");
  const outstanding = overview?.range_totals?.outstanding ?? 0;
  const outstandingCount = overview?.range_totals?.outstanding_count ?? 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sales</h1>
          <p className="subtitle">
            {result.count.toLocaleString("en-US")} invoice(s) matched - this page {money(total)} ETB, {money(total - paid)} unpaid on this page
            {" · "}
            <strong>{money(outstanding)}</strong> outstanding all time ({outstandingCount.toLocaleString("en-US")} invoices)
          </p>
        </div>
      </div>

      <div className="readonly-banner">
        Sales recording and payment entry are disabled in the web admin. Record sales on the studio app.
      </div>

      <form className="toolbar" action="/sales">
        <input className="input" name="q" placeholder="Search invoice or customer" defaultValue={q} />
        {from ? <input type="hidden" name="from" value={from} /> : null}
        {to ? <input type="hidden" name="to" value={to} /> : null}
        <button className="btn ghost" type="submit">Search</button>
      </form>

      <RangeFilter showAll />

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {rows.length ? (
          <table className="clickable">
            <thead>
              <tr>
                <th></th>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Date</th>
                <th className="num">Total</th>
                <th className="num">Paid</th>
                <th className="num">Remaining</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <RowLink key={row.public_id} href={`/sales/${row.public_id}`}>
                  <td>
                    {row.photo ? (
                      <img className="thumb" src={`${API_URL}${row.photo}`} alt="" loading="lazy" />
                    ) : (
                      <span className="muted">-</span>
                    )}
                  </td>
                  <td className="code">
                    <Link href={`/sales/${row.public_id}`}>{row.code}</Link>
                  </td>
                  <td>{row.consignee || <span className="muted">walk-in</span>}</td>
                  <td className="muted">{shortDate(row.issued_at)}</td>
                  <td className="num">{money(row.grand_total)}</td>
                  <td className="num">{money(row.received_amount)}</td>
                  <td className="num">{row.remaining > 0 ? money(row.remaining) : "-"}</td>
                  <td>
                    <Badge status={row.is_completed ? "settled" : row.has_credit ? "pending" : "approved"} />
                  </td>
                </RowLink>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No sales matched. Save a sale in the shop app or change the filters.</div>
        )}
      </div>

      <Pagination
        page={result.page}
        pages={result.pages}
        count={result.count}
        basePath="/sales"
        params={{ q, from, to }}
      />
    </>
  );
}
