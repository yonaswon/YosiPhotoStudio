import CashEntryForm from "../../../components/CashEntryForm";
import Pagination from "../../../components/Pagination";
import { apiFetch } from "../../../lib/api";
import { clean, dateTime, money } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function CashPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const kind = params?.kind || "";
  const query = new URLSearchParams({ page: String(page), page_size: "50" });
  if (kind) query.set("kind", kind);
  const { data } = await apiFetch(`/cash?${query.toString()}`);
  const result = data || { results: [], count: 0, pages: 1 };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Cash ledger</h1>
          <p className="subtitle">Cash and transfer entries recorded by the studio or added by the admin.</p>
        </div>
        <CashEntryForm />
      </div>

      <form className="toolbar" action="/cash">
        <select className="input" name="kind" defaultValue={kind}>
          <option value="">All entries</option>
          <option value="sale_cash">Sale cash</option>
          <option value="admin_cash">Admin cash</option>
          <option value="cost">Cost</option>
          <option value="lunch">Lunch</option>
          <option value="bonus">Bonus</option>
          <option value="transfer_out">Transfer out</option>
        </select>
        <button className="btn ghost" type="submit">Filter</button>
      </form>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Kind</th>
              <th className="num">Amount</th>
              <th>Invoice</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {(result.results || []).map((row) => (
              <tr key={row.public_id}>
                <td className="muted">{dateTime(row.date)}</td>
                <td>{String(row.kind || "").replace(/_/g, " ")}</td>
                <td className={`num ${row.amount >= 0 ? "value-pos" : "value-neg"}`}>{money(row.amount)}</td>
                <td className="code">{clean(row.voucher_code) || "-"}</td>
                <td className="muted">{clean(row.note) || "-"}</td>
              </tr>
            ))}
            {!result.results?.length ? (
              <tr><td colSpan={5}><div className="empty">No cash entries matched.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Pagination page={result.page} pages={result.pages} count={result.count} basePath="/cash" params={{ kind }} />
    </>
  );
}
