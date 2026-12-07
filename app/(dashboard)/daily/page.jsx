import { apiFetch } from "../../../lib/api";
import { money, shortDate } from "../../../lib/format";

export const dynamic = "force-dynamic";

function PeriodCard({ title, subtitle, data }) {
  return (
    <div className="card">
      <div className="stat-label">{title}</div>
      <div className="stat-value">{money(data?.sales)}</div>
      <div className="stat-hint">{subtitle}</div>
      <div style={{ marginTop: 12, display: "grid", gap: 6, fontSize: 13 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="muted">Collected</span>
          <strong>{money(data?.collected)}</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="muted">Cash / bank</span>
          <span>{money(data?.cash)} / {money(data?.bank)}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="muted">Costs</span>
          <span>{money(data?.costs)}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="muted">Profit</span>
          <span className={data?.profit >= 0 ? "value-pos" : "value-neg"}>{money(data?.profit)}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="muted">Invoices</span>
          <span>{data?.invoices || 0}</span>
        </div>
      </div>
    </div>
  );
}

export default async function DailyPage() {
  const { data, unauthorized } = await apiFetch("/daily");
  if (unauthorized) {
    return <div className="card empty">Your session expired. Please sign in again.</div>;
  }
  const daily = data || {};
  const series = daily.series || [];
  const max = Math.max(1, ...series.map((row) => Number(row.sales || 0)));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Daily totals</h1>
          <p className="subtitle">Today, yesterday, this week and this month - live from the shop PC.</p>
        </div>
      </div>

      <div className="grid grid-4">
        <PeriodCard title="Today" subtitle={shortDate(new Date().toISOString().slice(0, 10))} data={daily.today} />
        <PeriodCard title="Yesterday" subtitle="Previous day" data={daily.yesterday} />
        <PeriodCard title="This week" subtitle="Since Monday" data={daily.week} />
        <PeriodCard title="This month" subtitle="Since the 1st" data={daily.month} />
      </div>

      <div className="card" style={{ marginTop: 18, padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "16px 18px 8px" }}>
          <h2 className="card-title" style={{ margin: 0 }}>Last 7 days</h2>
        </div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th className="num">Invoices</th>
              <th className="num">Sales</th>
              <th className="num">Collected</th>
              <th className="num">Costs</th>
              <th className="num">Lunch</th>
              <th className="num">Bonus</th>
              <th className="num">Profit</th>
              <th>Trend</th>
            </tr>
          </thead>
          <tbody>
            {series.map((row) => (
              <tr key={row.date}>
                <td>{shortDate(row.date)}</td>
                <td className="num">{row.invoices}</td>
                <td className="num">{money(row.sales)}</td>
                <td className="num">{money(row.collected)}</td>
                <td className="num">{money(row.costs)}</td>
                <td className="num">{money(row.lunch)}</td>
                <td className="num">{money(row.bonus)}</td>
                <td className={`num ${row.profit >= 0 ? "value-pos" : "value-neg"}`}>{money(row.profit)}</td>
                <td>
                  <span className="mini-bar" style={{ width: `${Math.round((Number(row.sales || 0) / max) * 100)}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
