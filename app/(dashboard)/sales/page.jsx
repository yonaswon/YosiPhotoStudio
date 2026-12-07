import Link from "next/link";

import Badge from "../../../components/Badge";
import RowLink from "../../../components/RowLink";
import Pagination from "../../../components/Pagination";
import RangeFilter from "../../../components/RangeFilter";
import { apiFetch } from "../../../lib/api";
import { assetUrl, dateTime, money, shortDate } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function SalesPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const q = params?.q || "";
  const from = params?.from;
  const to = params?.to;
  const view = params?.view === "collectable" ? "collectable" : "sales";
  const collectable = view === "collectable";

  const query = new URLSearchParams({ page: String(page), page_size: "25" });
  if (q) query.set("q", q);
  if (from) {
    query.set("from", from);
    query.set("to", to || from);
  }
  if (collectable) query.set("view", "collectable");

  const { data } = await apiFetch(`/sales?${query.toString()}`);
  const result = data || { results: [], count: 0, pages: 1 };
  const rows = result.results || [];
  const total = rows.reduce((sum, row) => sum + Number(row.grand_total || 0), 0);
  const paid = rows.reduce((sum, row) => sum + Number(row.received_amount || 0), 0);
  const collected = rows.reduce((sum, row) => sum + Number(row.collected_in_range || 0), 0);
  const { data: overview } = await apiFetch("/dashboard");
  const outstanding = overview?.range_totals?.outstanding ?? 0;
  const outstandingCount = overview?.range_totals?.outstanding_count ?? 0;

  function viewHref(nextView) {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (from) {
      next.set("from", from);
      next.set("to", to || from);
    }
    if (nextView === "collectable") next.set("view", "collectable");
    const value = next.toString();
    return value ? `/sales?${value}` : "/sales";
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sales</h1>
          <p className="subtitle">
            {result.count.toLocaleString("en-US")} invoice(s) matched
            {collectable ? (
              <> - <strong>{money(collected)}</strong> collected in range on this page</>
            ) : (
              <> - this page {money(total)} ETB, {money(total - paid)} unpaid on this page</>
            )}
            {" · "}
            <strong>{money(outstanding)}</strong> outstanding all time ({outstandingCount.toLocaleString("en-US")} invoices)
          </p>
        </div>
      </div>

      <div className="readonly-banner">
        Sales recording and payment entry are disabled in the web admin. Record sales on the studio app.
      </div>

      <div className="filter-scroll">
        <Link className={`chip ${collectable ? "" : "active"}`} href={viewHref("sales")}>Sales</Link>
        <Link className={`chip ${collectable ? "active" : ""}`} href={viewHref("collectable")}>All collectables</Link>
      </div>
      {collectable ? (
        <div className="toolbar-note" style={{ margin: "-6px 0 12px" }}>
          Sales issued in the selected period, plus older invoices that received an additional partial or completion payment in it. Those older invoices are shaded red; prepayments stay normal.
        </div>
      ) : null}

      <form className="toolbar" action="/sales">
        <input className="input" name="q" placeholder="Search invoice or customer" defaultValue={q} />
        {from ? <input type="hidden" name="from" value={from} /> : null}
        {to ? <input type="hidden" name="to" value={to} /> : null}
        {collectable ? <input type="hidden" name="view" value="collectable" /> : null}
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
                {collectable ? <th className="num">Collected in range</th> : null}
                {collectable ? <th>Last payment</th> : null}
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <RowLink
                  key={row.public_id}
                  href={`/sales/${row.public_id}`}
                  className={collectable && row.is_out_of_range ? "row-collected-outside" : undefined}
                >
                  <td>
                    {row.photo ? (
                      <img className="thumb" src={assetUrl(row.photo)} alt="" loading="lazy" />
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
                  {collectable ? (
                    <td className={`num ${row.is_out_of_range && row.collected_in_range > 0 ? "value-neg" : ""}`}>
                      {row.collected_in_range > 0 ? money(row.collected_in_range) : "-"}
                    </td>
                  ) : null}
                  {collectable ? (
                    <td className="muted">{row.last_payment_at ? dateTime(row.last_payment_at) : "-"}</td>
                  ) : null}
                  <td>
                    <Badge status={row.has_credit ? "pending" : row.is_completed ? "settled" : "approved"} />
                    {collectable && row.is_out_of_range ? (
                      <span className="badge red" style={{ marginLeft: 6 }}>Collected in period</span>
                    ) : null}
                  </td>
                </RowLink>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            {collectable
              ? "No collectables matched. Change the date filter or check that payments were synced from the shop app."
              : "No sales matched. Save a sale in the shop app or change the filters."}
          </div>
        )}
      </div>

      <Pagination
        page={result.page}
        pages={result.pages}
        count={result.count}
        basePath="/sales"
        params={{ q, from, to, view: collectable ? "collectable" : "" }}
      />
    </>
  );
}
