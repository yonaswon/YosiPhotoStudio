import Pagination from "../../../components/Pagination";
import RemoteImage from "../../../components/RemoteImage";
import { apiFetch } from "../../../lib/api";
import { assetUrl, clean, shortDate } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function PhotosPage({ searchParams }) {
  const params = await searchParams;
  const page = Number(params?.page || 1);
  const query = new URLSearchParams({ page: String(page), page_size: "24" });
  const { data, error } = await apiFetch(`/photos?${query.toString()}`);
  const { data: settings } = await apiFetch("/settings");
  const result = data || { results: [], count: 0, pages: 1 };
  const rows = result.results || [];
  const retention = settings?.photo_retention_days || 12;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Photos</h1>
          <p className="subtitle">
            Server copies only. Non-credit photos expire after {retention} days. Credit-sale photos stay until the credit is completed.
          </p>
        </div>
      </div>

      {error ? <div className="card empty" style={{ color: "var(--red)" }}>{error}</div> : null}

      {rows.length ? (
        <div className="photo-grid">
          {rows.map((row) => (
            <a key={row.public_id} className="photo" href={assetUrl(row.url)} target="_blank" rel="noreferrer">
              <RemoteImage src={assetUrl(row.url)} alt={row.voucher} />
              <div className="photo-meta">
                <span className="code">{row.voucher}</span>
                <span>{shortDate(row.issued_at)}</span>
              </div>
              {row.consignee ? <div className="photo-meta">{clean(row.consignee)}</div> : null}
            </a>
          ))}
        </div>
      ) : (
        <div className="card empty">
          No photos on the server yet. Credit photos upload while the credit is open; other photos follow the {retention}-day retention.
        </div>
      )}

      <Pagination page={result.page} pages={result.pages} count={result.count} basePath="/photos" />
    </>
  );
}
