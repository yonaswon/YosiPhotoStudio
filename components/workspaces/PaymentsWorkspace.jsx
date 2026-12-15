"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import ChromeIcon from "../ChromeIcon";
import ImageViewer from "../ImageViewer";
import { Ribbon, RibbonButton, RibbonSpacer, RibbonText } from "../Ribbon";
import { assetUrl, clean, dateTime, money, shortDate } from "../../lib/format";

function statusTone(status) {
  const value = String(status || "").toLowerCase();
  if (["verified", "approved", "settled", "ok", "matched"].includes(value)) return "green";
  if (["failed", "rejected", "mismatch", "duplicate"].includes(value)) return "red";
  if (["pending", "manual_review", "needs_review"].includes(value)) return "amber";
  return "grey";
}

export default function PaymentsWorkspace() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ count: 0, page: 1, pages: 1 });
  const [proofs, setProofs] = useState([]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [applied, setApplied] = useState({ q: "", kind: "", page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState(null);

  const load = useCallback(async (filters) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(filters.page || 1), page_size: "25" });
      if (filters.q) params.set("q", filters.q);
      if (filters.kind) params.set("kind", filters.kind);
      const [paymentsRes, proofsRes] = await Promise.all([
        fetch(`/api/data/payments?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/data/proofs?unlinked=1&page_size=10", { cache: "no-store" }),
      ]);
      const data = await paymentsRes.json().catch(() => ({}));
      if (!paymentsRes.ok) {
        setError(data.detail || "Could not load payments.");
        setRows([]);
      } else {
        setRows(data.results || []);
        setMeta({ count: data.count || 0, page: data.page || 1, pages: data.pages || 1 });
      }
      if (proofsRes.ok) {
        const proofData = await proofsRes.json().catch(() => ({}));
        setProofs(proofData.results || []);
      }
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(applied);
  }, [applied, load]);

  useEffect(() => {
    function onLive(event) {
      const type = String(event.detail?.type || "");
      if (type.startsWith("payment.") || type.startsWith("proof.") || type.startsWith("sale.")) {
        load(applied);
      }
    }
    window.addEventListener("yosi:live", onLive);
    return () => window.removeEventListener("yosi:live", onLive);
  }, [applied, load]);

  function apply(event) {
    event?.preventDefault();
    setApplied({ q: query.trim(), kind, page: 1 });
  }

  function clear() {
    setQuery("");
    setKind("");
    setApplied({ q: "", kind: "", page: 1 });
  }

  const pageTotal = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);

  return (
    <div className="ws">
      <Ribbon>
        <RibbonButton chrome="refresh" label="Refresh" onClick={() => load(applied)} busy={loading} />
        <RibbonSpacer />
        <RibbonText>{meta.count.toLocaleString("en-US")} payment line(s)</RibbonText>
      </Ribbon>
      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Payments &amp; proofs</h1>
            <p className="ws-sub">
              Cash and bank lines recorded on the shop PC, with the PayProof receipt behind each bank transfer.
            </p>
          </div>
        </div>

        <form className="ws-row ws-mb" onSubmit={apply}>
          <input
            className="inputx sm"
            style={{ width: 200 }}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Invoice number"
            aria-label="Search by invoice number"
          />
          <select className="inputx sm" style={{ width: 160 }} value={kind} onChange={(event) => setKind(event.target.value)} aria-label="Payment method">
            <option value="">All methods</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank transfer</option>
          </select>
          <button className="btnx primary" type="submit" disabled={loading}>Filter</button>
          {applied.q || applied.kind ? (
            <button className="btnx ghost" type="button" onClick={clear}>Clear</button>
          ) : null}
          <span className="ws-grow" />
          <span className="muted">This page: {money(pageTotal)} ETB</span>
        </form>

        {error ? <div className="ws-banner err">{error}</div> : null}

        <div className="ws-grid-wrap">
          <table className="ws-grid">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Received</th>
                <th>Method</th>
                <th className="num">Amount</th>
                <th>Proof</th>
                <th>Bank screenshot</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length ? (
                <tr><td colSpan={7}><div className="ws-empty">Loading payments…</div></td></tr>
              ) : null}
              {rows.map((row) => {
                const screenshot = row.proof_image_url || row.proof_transaction_image_url;
                return (
                  <tr key={row.public_id || `${row.voucher_code}-${row.received_at}-${row.amount}`}>
                    <td className="code">
                      {row.voucher_public_id ? (
                        <Link className="linkx" href={`/sales?invoice=${encodeURIComponent(row.voucher_public_id)}`}>{clean(row.voucher_code)}</Link>
                      ) : (
                        clean(row.voucher_code) || "-"
                      )}
                    </td>
                    <td className="muted">{dateTime(row.received_at)}</td>
                    <td>{row.kind === "bank" ? "Bank transfer" : "Cash"}</td>
                    <td className="num">{money(row.amount)}</td>
                    <td>{row.proof ? `#${row.proof}` : <span className="muted">-</span>}</td>
                    <td>
                      {row.kind === "bank" && screenshot ? (
                        <button
                          type="button"
                          className="thumb-btn"
                          onClick={() => setViewer({ src: assetUrl(screenshot), title: `PayProof ${row.proof || ""} — ${row.voucher_code}` })}
                          aria-label={`View PayProof screenshot for ${row.voucher_code}`}
                        >
                          <img className="thumb" src={assetUrl(screenshot)} alt="" loading="lazy" />
                        </button>
                      ) : (
                        <span className="muted">-</span>
                      )}
                    </td>
                    <td><span className={`badgex ${statusTone(row.status)}`}>{String(row.status || "").replace(/_/g, " ") || "-"}</span></td>
                  </tr>
                );
              })}
              {!loading && !rows.length && !error ? (
                <tr><td colSpan={7}><div className="ws-empty">No payments matched.</div></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="ws-foot">
          <div className="ws-foot-left">
            <span>Page {meta.page} of {meta.pages} · {meta.count.toLocaleString("en-US")} payment line(s)</span>
          </div>
          <div className="ws-foot-right ws-pager">
            <button
              type="button"
              className="btnx sm"
              disabled={applied.page <= 1 || loading}
              onClick={() => setApplied((cur) => ({ ...cur, page: Math.max(1, cur.page - 1) }))}
            >
              <ChromeIcon name="chevronLeft" size={13} /> Prev
            </button>
            <button
              type="button"
              className="btnx sm"
              disabled={applied.page >= meta.pages || loading}
              onClick={() => setApplied((cur) => ({ ...cur, page: cur.page + 1 }))}
            >
              Next <ChromeIcon name="chevronRight" size={13} />
            </button>
          </div>
        </div>

        <div className="ws-card flush ws-section-gap">
          <div style={{ padding: "10px 12px 6px" }}>
            <h2 className="ws-card-title" style={{ marginBottom: 2 }}>Unconnected PayProof receipts</h2>
            <p className="ws-sub">Receipts the shop PC can still connect to a pending bank line. Connection is done on the shop PC.</p>
          </div>
          <div className="ws-grid-wrap flush">
            <table className="ws-grid">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>PayProof ID</th>
                  <th>Bank</th>
                  <th>Reference</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th>Image</th>
                </tr>
              </thead>
              <tbody>
                {proofs.map((proof) => {
                  const image = proof.image_url || proof.transaction_image_url;
                  return (
                    <tr key={proof.payproof_id}>
                      <td className="muted">{dateTime(proof.verified_at || proof.transaction_date || proof.created_at)}</td>
                      <td>#{proof.payproof_id}</td>
                      <td>{clean(proof.bank) || "-"}</td>
                      <td className="code">{clean(proof.reference) || "-"}</td>
                      <td className="num">{proof.amount == null ? "-" : money(proof.amount)}</td>
                      <td><span className={`badgex ${statusTone(proof.status)}`}>{String(proof.status || "").replace(/_/g, " ")}</span></td>
                      <td>
                        {image ? (
                          <button
                            type="button"
                            className="thumb-btn"
                            onClick={() => setViewer({ src: assetUrl(image), title: `PayProof #${proof.payproof_id}` })}
                            aria-label={`View PayProof #${proof.payproof_id}`}
                          >
                            <img className="thumb" src={assetUrl(image)} alt="" loading="lazy" />
                          </button>
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!proofs.length ? (
                  <tr><td colSpan={7}><div className="ws-empty">No unconnected PayProof receipts.</div></td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        <p className="ws-sub ws-mt">Last refreshed {shortDate(new Date())}</p>
      </div>

      <ImageViewer open={Boolean(viewer)} src={viewer?.src} title={viewer?.title} onClose={() => setViewer(null)} />
    </div>
  );
}
