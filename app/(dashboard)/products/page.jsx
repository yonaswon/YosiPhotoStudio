import Link from "next/link";

import Pagination from "../../../components/Pagination";
import RowLink from "../../../components/RowLink";
import { apiFetch } from "../../../lib/api";
import { clean, money } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const q = params?.q || "";

  const query = new URLSearchParams({ page: String(page), page_size: "25" });
  if (q) query.set("q", q);

  const { data } = await apiFetch(`/products?${query.toString()}`);
  const result = data || { results: [], count: 0, pages: 1 };
  const rows = result.results || [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Products & costs</h1>
          <p className="subtitle">The outside-studio costs configured on the shop PC for every product.</p>
        </div>
      </div>

      <form className="toolbar" action="/products">
        <input className="input" name="q" placeholder="Search product or code" defaultValue={q} />
        <button className="btn ghost" type="submit">Search</button>
      </form>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {rows.length ? (
          <table className="clickable">
            <thead>
              <tr>
                <th>Product</th>
                <th className="num">Price</th>
                <th>Costs</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <RowLink key={row.public_id} href={`/products/${encodeURIComponent(row.code)}`}>
                  <td>
                    <Link href={`/products/${encodeURIComponent(row.code)}`} className="code">
                      {clean(row.name) || row.code}
                    </Link>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {clean(row.code)} - {clean(row.uom) || "-"}
                    </div>
                  </td>
                  <td className="num">{money(row.price)}</td>
                  <td>
                    {row.costs?.length ? (
                      <div className="pill-row">
                        {row.costs.map((cost) => (
                          <span key={cost.id} className={`badge ${cost.is_active ? "blue" : "grey"}`}>
                            {clean(cost.name)} : {money(cost.amount)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">No costs</span>
                    )}
                  </td>
                </RowLink>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No products matched.</div>
        )}
      </div>

      <Pagination page={result.page} pages={result.pages} count={result.count} basePath="/products" params={{ q }} />
    </>
  );
}
