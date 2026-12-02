import Link from "next/link";

export default function Pagination({ page = 1, pages = 1, count = 0, basePath, params = {} }) {
  if (!count) return null;
  const build = (target) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
    });
    query.set("page", String(target));
    return `${basePath}?${query.toString()}`;
  };

  const start = Math.max(1, Math.min(page - 2, Math.max(1, pages - 4)));
  const numbers = [];
  for (let i = start; i <= Math.min(pages, start + 4); i += 1) numbers.push(i);

  return (
    <div className="pagination">
      <span className="muted">
        {count.toLocaleString("en-US")} record{count === 1 ? "" : "s"} - page {page} of {pages}
      </span>
      <div className="pager">
        {page > 1 ? (
          <Link className="btn small ghost" href={build(page - 1)}>Previous</Link>
        ) : (
          <span className="btn small ghost disabled">Previous</span>
        )}
        {numbers.map((number) => (
          <Link
            key={number}
            href={build(number)}
            className={`btn small ${number === page ? "primary" : "ghost"}`}
          >
            {number}
          </Link>
        ))}
        {page < pages ? (
          <Link className="btn small ghost" href={build(page + 1)}>Next</Link>
        ) : (
          <span className="btn small ghost disabled">Next</span>
        )}
      </div>
    </div>
  );
}
