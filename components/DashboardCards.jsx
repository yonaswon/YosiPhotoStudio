"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import Drawer from "./Drawer";
import { clean, dateTime, money, shortDate } from "../lib/format";

function SalesRows({ rows, showRemaining }) {
  if (!rows.length) return <div className="empty">Nothing in this period.</div>;
  return (
    <table>
      <thead>
        <tr>
          <th>Invoice</th>
          <th>Customer</th>
          <th>Date</th>
          <th className="num">Total</th>
          {showRemaining ? <th className="num">Remaining</th> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.public_id}>
            <td className="code"><Link href={`/sales/${row.public_id}`} onClick={(event) => event.stopPropagation()}>{row.code}</Link></td>
            <td>{clean(row.consignee) || <span className="muted">walk-in</span>}</td>
            <td className="muted">{shortDate(row.issued_at)}</td>
            <td className="num">{money(row.grand_total)}</td>
            {showRemaining ? <td className="num">{row.remaining > 0 ? money(row.remaining) : "-"}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CashRows({ rows }) {
  if (!rows.length) return <div className="empty">No cash movements in this period.</div>;
  return (
    <table>
      <thead>
        <tr>
          <th>When</th>
          <th>Type</th>
          <th>Reference</th>
          <th className="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.public_id}>
            <td className="muted">{dateTime(row.date)}</td>
            <td>{String(row.kind || "").replace(/_/g, " ")}</td>
            <td>{clean(row.voucher_code) || clean(row.note) || "-"}</td>
            <td className="num">{money(row.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function DashboardCards({ totals, counts, range }) {
  const [drawer, setDrawer] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const from = range?.from;
  const to = range?.to;
  const rangeText = from === to ? shortDate(from) : `${shortDate(from)} - ${shortDate(to)}`;
  const monthStart = `${new Date().toISOString().slice(0, 8)}01`;
  const today = new Date().toISOString().slice(0, 10);

  const load = useCallback(async (path) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/data/${path}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        setError(data.detail || "Could not load the details.");
        setRows([]);
      } else {
        setRows(data.results || []);
      }
    } catch (err) {
      setError(String(err));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  function openDrawer(kind) {
    const query = from ? `from=${from}&to=${to || from}` : "";
    if (kind === "sales") {
      setDrawer({ kind, title: "Sales", subtitle: rangeText });
      load(`sales?page_size=50&${query}`);
    } else if (kind === "cash") {
      setDrawer({ kind, title: "Cash collected", subtitle: rangeText });
      load(`cash?page_size=100&${query}`);
    } else if (kind === "credit") {
      setDrawer({ kind, title: "Outstanding credit", subtitle: rangeText });
      load(`sales?credit=1&page_size=50&${query}`);
    } else if (kind === "month") {
      setDrawer({ kind, title: "This month", subtitle: `${shortDate(monthStart)} - ${shortDate(today)}` });
      load(`sales?page_size=50&from=${monthStart}&to=${today}`);
    }
  }

  return (
    <>
      <div className="grid grid-4" style={{ marginBottom: 18 }}>
        <button type="button" className="card card-button" onClick={() => openDrawer("sales")}>
          <div className="stat-label">Sales</div>
          <div className="stat-value">{money(totals.sales_total)}</div>
          <div className="stat-hint">{totals.sales_count || 0} invoice(s) - {rangeText}</div>
          <span className="card-more">View details</span>
        </button>
        <button type="button" className="card card-button" onClick={() => openDrawer("cash")}>
          <div className="stat-label">Cash collected</div>
          <div className="stat-value">{money(totals.cash_collected)}</div>
          <div className="stat-hint">Product costs {money(totals.costs)}</div>
          <span className="card-more">View entries</span>
        </button>
        <button type="button" className="card card-button" onClick={() => openDrawer("credit")}>
          <div className="stat-label">Outstanding credit</div>
          <div className="stat-value">{money(totals.credit)}</div>
          <div className="stat-hint">From the selected period</div>
          <span className="card-more">View invoices</span>
        </button>
        <button type="button" className="card card-button" onClick={() => openDrawer("month")}>
          <div className="stat-label">This month</div>
          <div className="stat-value">{money(counts.month_sales)}</div>
          <div className="stat-hint">{counts.vouchers || 0} invoices in total</div>
          <span className="card-more">View month</span>
        </button>
      </div>

      <Drawer
        open={Boolean(drawer)}
        title={drawer?.title || ""}
        subtitle={drawer?.subtitle || ""}
        onClose={() => setDrawer(null)}
      >
        {loading ? <div className="empty">Loading...</div> : null}
        {error ? <div className="empty">{error}</div> : null}
        {!loading && !error && drawer?.kind === "cash" ? <CashRows rows={rows} /> : null}
        {!loading && !error && drawer && drawer.kind !== "cash" ? (
          <SalesRows rows={rows} showRemaining={drawer.kind === "credit"} />
        ) : null}
      </Drawer>
    </>
  );
}
