import Link from "next/link";

import Pagination from "../../../components/Pagination";
import RangeFilter from "../../../components/RangeFilter";
import { apiFetch } from "../../../lib/api";
import { clean, dateTime, money } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function CostsPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const q = params?.q || "";
  const from = params?.from;
  const to = params?.to;

  const query = new URLSearchParams({ page: String(page), page_size: "30" });
  if (q) query.set("q", q);
  if (from) {
    query.set("from", from);
    query.set("to", to || from);
  }

  const [{ data }, { data: productsData }] = await Promise.all([
    apiFetch(`/costs?${query.toString()}`),
    apiFetch("/products?all=1"),
  ]);
  const result = data || { results: [], count: 0, pages: 1 };
  const rows = result.results || [];
  const productByCode = new Map((productsData?.results || []).map((product) => [product.code, product]));
  const total = rows.reduce((sum, row) => sum + (row.cost_status === "draft" ? 0 : Number(row.amount || 0)), 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Product costs</h1>
          <p className="subtitle">
            Outside-studio costs recorded on sales. Posted costs are deducted from cash; staged costs stay in Draft until the shop records them.
          </p>
        </div>
        <div className="sync-line">
          Page total <strong style={{ marginLeft: 6 }}>{money(total)}</strong>
        </div>
      </div>

      <form className="toolbar" action="/costs">
        <input className="input" name="q" placeholder="Search cost or invoice" defaultValue={q} />
        {from ? <input type="hidden" name="from" value={from} /> : null}
        {to ? <input type="hidden" name="to" value={to} /> : null}
        <button className="btn ghost" type="submit">Search</button>
      </form>

      <RangeFilter showAll />

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {rows.length ? (
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Order</th>
                <th>Customer</th>
                <th>Cost</th>
                <th>Type</th>
                <th>Product</th>
                <th>Category</th>
                <th className="num">Qty</th>
                <th className="num">Unit</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.public_id}>
                  <td className="muted">{dateTime(row.paid_at)}</td>
                  <td className="code">
                    {row.voucher_public_id ? (
                      <Link href={`/sales/${row.voucher_public_id}`}>{row.voucher_code}</Link>
                    ) : (
                      row.voucher_code
                    )}
                  </td>
                  <td>{clean(row.consignee) || "-"}</td>
                  <td>{clean(row.name)}</td>
                  <td>
                    <span className={`badge ${row.cost_status === "draft" ? "pending" : row.cost_type === "automatic" ? "blue" : "grey"}`}>
                      {row.cost_status === "draft" ? "Draft" : row.cost_type === "automatic" ? "Automatic" : row.cost_type === "staged" ? "Staged" : row.cost_type === "bonus" ? "Bonus" : "Preferential"}
                    </span>
                  </td>
                  <td className="muted code">{clean(row.product_code) || "-"}</td>
                  <td><span className="category-pill">{clean(productByCode.get(row.product_code)?.category) || "Uncategorized"}</span></td>
                  <td className="num">{row.quantity ?? 1}</td>
                  <td className="num">{money(row.unit_amount ?? row.amount)}</td>
                  <td className="num">{money(row.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No costs in this period.</div>
        )}
      </div>

      <Pagination page={result.page} pages={result.pages} count={result.count} basePath="/costs" params={{ q, from, to }} />
    </>
  );
}
