"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { Ribbon, RibbonButton, RibbonInput, RibbonSelect, RibbonSep } from "../Ribbon";
import ProductCostsModal from "./ProductCostsModal";
import ProductFormModal from "./ProductFormModal";
import { PRODUCT_COST_OPTIONS, PRODUCT_TYPE_OPTIONS } from "../../lib/filters";
import { clean, money } from "../../lib/format";
import { toast } from "../../lib/toast";

const DEFAULT_FILTERS = { type: "All", category: "", cost: "All costs", search: "" };

function errorText(data, fallback = "Request failed") {
  return (data && (data.detail || data.error)) || fallback;
}

function extractPreferenceList(payload) {
  const list = Array.isArray(payload) ? payload : payload?.results || [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const text = clean(typeof item === "string" ? item : item?.description ?? item?.name ?? "");
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

function mergeUnique(...lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const value of list || []) {
      const text = clean(value);
      if (!text) continue;
      const key = text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(text);
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

function matchesFilters(row, filters) {
  if (filters.type === "Service" && !row.is_service) return false;
  if (filters.type === "Non Service" && row.is_service) return false;

  if (filters.category && (clean(row.category) || "Uncategorized") !== filters.category) return false;

  const costs = Array.isArray(row.costs) ? row.costs : [];
  if (filters.cost === "Automatic" && !costs.some((cost) => String(cost?.cost_type).toLowerCase() === "automatic")) {
    return false;
  }
  if (
    filters.cost === "Preferential" &&
    !costs.some((cost) => String(cost?.cost_type).toLowerCase() === "preferential")
  ) {
    return false;
  }
  if (filters.cost === "Has costs" && !costs.length) return false;
  if (filters.cost === "No costs" && costs.length) return false;

  const query = clean(filters.search).toLowerCase();
  if (query) {
    const haystack =
      `${clean(row.name)} ${clean(row.code)} ${clean(row.category)} ${clean(row.uom)} ${clean(row.remark)}`.toLowerCase();
    if (!haystack.includes(query)) return false;
  }
  return true;
}

function activeCostsText(row) {
  const active = (Array.isArray(row.costs) ? row.costs : []).filter((cost) => cost?.is_active);
  if (!active.length) return "";
  return active.map((cost) => `${clean(cost.name) || "Cost"}: ${money(cost.amount)}`).join(", ");
}

export default function ProductsWorkspace() {
  const aliveRef = useRef(true);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedCode, setSelectedCode] = useState(null);

  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS });
  const [applied, setApplied] = useState({ ...DEFAULT_FILTERS });

  const [prefCategories, setPrefCategories] = useState([]);
  const [prefUoms, setPrefUoms] = useState([]);

  const [formDialog, setFormDialog] = useState(null);
  const [costsCode, setCostsCode] = useState(null);

  const loadProducts = useCallback(async (quiet = false) => {
    if (!quiet) {
      setLoading(true);
      setLoadError("");
    }
    try {
      const response = await fetch("/api/data/products?all=1", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorText(data));
      if (!aliveRef.current) return;

      const raw = Array.isArray(data) ? data : data?.results || [];
      const seen = new Set();
      const next = [];
      for (const item of raw) {
        if (!item) continue;
        const code = String(item.code ?? "").trim();
        if (!code || seen.has(code)) continue;
        seen.add(code);
        next.push(item);
      }
      next.sort(
        (a, b) => clean(a.name).localeCompare(clean(b.name)) || String(a.code).localeCompare(String(b.code)),
      );
      setRows(next);
      setLoadError("");
    } catch (err) {
      if (!aliveRef.current) return;
      if (!quiet) setLoadError(err?.message || "Request failed");
    } finally {
      if (aliveRef.current && !quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    loadProducts(false);
  }, [loadProducts]);

  // Category / UOM suggestions — failures are ignored, the form still accepts free text.
  useEffect(() => {
    let cancelled = false;
    async function loadPreferences() {
      const results = await Promise.allSettled([
        fetch("/api/data/preferences?type=3", { cache: "no-store" }).then((response) =>
          response.ok ? response.json() : null,
        ),
        fetch("/api/data/preferences?type=2", { cache: "no-store" }).then((response) =>
          response.ok ? response.json() : null,
        ),
      ]);
      if (cancelled) return;
      if (results[0].status === "fulfilled") setPrefCategories(extractPreferenceList(results[0].value));
      if (results[1].status === "fulfilled") setPrefUoms(extractPreferenceList(results[1].value));
    }
    loadPreferences();
    return () => {
      cancelled = true;
    };
  }, []);

  // Live updates reload the list without closing any open dialog.
  useEffect(() => {
    let debounce = null;
    function onLive(event) {
      const type = String(event?.detail?.type || "").toLowerCase();
      if (
        !(
          type.startsWith("change.") ||
          type.startsWith("product.") ||
          type.startsWith("article_cost.") ||
          type.startsWith("cost.") ||
          type.startsWith("sync.") ||
          type.includes("applied")
        )
      ) {
        return;
      }
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        debounce = null;
        loadProducts(true);
      }, 600);
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      if (debounce) clearTimeout(debounce);
      window.removeEventListener("yosi:live", onLive);
    };
  }, [loadProducts]);

  const selected = useMemo(
    () => rows.find((row) => selectedCode != null && String(row.code) === String(selectedCode)) || null,
    [rows, selectedCode],
  );

  const filtered = useMemo(() => rows.filter((row) => matchesFilters(row, applied)), [rows, applied]);

  const categoryOptions = useMemo(() => {
    const names = new Set();
    for (const row of rows) names.add(clean(row.category) || "Uncategorized");
    if (filters.category) names.add(filters.category);
    if (applied.category) names.add(applied.category);
    return [
      { value: "", label: "All categories" },
      ...[...names].sort((a, b) => a.localeCompare(b)).map((name) => ({ value: name, label: name })),
    ];
  }, [rows, filters.category, applied.category]);

  const categoryDatalist = useMemo(
    () => mergeUnique(prefCategories, rows.map((row) => clean(row.category))),
    [prefCategories, rows],
  );
  const uomDatalist = useMemo(
    () => mergeUnique(prefUoms, rows.map((row) => clean(row.uom))),
    [prefUoms, rows],
  );

  const costsProduct = useMemo(() => {
    if (costsCode == null) return null;
    return rows.find((row) => String(row.code) === String(costsCode)) || null;
  }, [rows, costsCode]);

  function setFilter(key, value) {
    const next = { ...filters, [key]: value };
    setFilters(next);
    setApplied(next);
  }

  function applyFilters() {
    setApplied({ ...filters, search: filters.search.trim() });
    loadProducts(false);
  }

  function handleClear() {
    setFilters({ ...DEFAULT_FILTERS });
    setApplied({ ...DEFAULT_FILTERS });
    loadProducts(false);
  }

  const openNew = useCallback(() => {
    setFormDialog({ mode: "new", product: null });
  }, []);

  const openEdit = useCallback((product) => {
    if (!product) return;
    setFormDialog({ mode: "edit", product });
  }, []);

  const openCosts = useCallback((product) => {
    if (!product) return;
    setCostsCode(String(product.code));
  }, []);

  const closeForm = useCallback(() => setFormDialog(null), []);
  const closeCosts = useCallback(() => setCostsCode(null), []);
  const reloadProducts = useCallback(() => loadProducts(true), [loadProducts]);

  const handleFormSaved = useCallback(
    (saved) => {
      if (saved?.code != null) setSelectedCode(String(saved.code));
      setFormDialog(null);
      loadProducts(true);
    },
    [loadProducts],
  );

  async function handleDelete(product) {
    if (!product) return;
    const code = product.code;
    const confirmed = window.confirm("Are you sure to delete this product?");
    if (!confirmed) return;
    try {
      let response = await fetch(`/api/data/products/${encodeURIComponent(code)}`, { method: "DELETE" });
      let data = await response.json().catch(() => null);

      if (response.ok) {
        toast("Product deactivated successfully.", "ok");
        setSelectedCode((current) => (current != null && String(current) === String(code) ? null : current));
      } else if (response.status === 404 || response.status === 405) {
        // Older backend builds do not expose DELETE; deactivate instead.
        response = await fetch(`/api/data/products/${encodeURIComponent(code)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_active: false }),
        });
        data = await response.json().catch(() => null);
        if (response.ok) {
          toast("Product deactivated successfully.", "ok");
          setSelectedCode((current) => (current != null && String(current) === String(code) ? null : current));
        } else {
          toast(errorText(data), "bad", 6500);
        }
      } else {
        // 400 on the current server: the product has transactions and cannot be deleted.
        toast(errorText(data), "bad", 6500);
      }
    } catch {
      toast("Request failed", "bad");
    } finally {
      await loadProducts(false);
    }
  }

  const defaultCategory = filters.category && filters.category !== "Uncategorized" ? filters.category : "";

  return (
    <div className="ws">
      <Ribbon>
        <RibbonButton icon="newProduct" label="New" onClick={openNew} title="New product" />
        <RibbonButton
          icon="editProduct"
          label="Edit"
          onClick={() => openEdit(selected)}
          disabled={!selected}
          title="Edit the selected product"
        />
        <RibbonButton
          icon="deleteProduct"
          label="Delete"
          onClick={() => handleDelete(selected)}
          disabled={!selected}
          title="Delete the selected product"
        />
        <RibbonButton
          label="Product Costs"
          onClick={() => openCosts(selected)}
          disabled={!selected}
          title="Manage outside costs for the selected product"
        />
        <RibbonSep />
        <RibbonButton
          icon="showProducts"
          label="Show"
          onClick={applyFilters}
          busy={loading}
          title="Apply filters and reload products"
        />
        <RibbonSelect
          label="Type"
          value={filters.type}
          onChange={(value) => setFilter("type", value)}
          options={PRODUCT_TYPE_OPTIONS}
        />
        <RibbonSelect
          label="Category"
          value={filters.category}
          onChange={(value) => setFilter("category", value)}
          options={categoryOptions}
          width={170}
        />
        <RibbonButton icon="clearProducts" label="Clear" onClick={handleClear} title="Clear all filters" />
        <RibbonSep />
        <RibbonSelect
          label="Costs"
          value={filters.cost}
          onChange={(value) => setFilter("cost", value)}
          options={PRODUCT_COST_OPTIONS}
        />
        <RibbonInput
          label="Product search"
          value={filters.search}
          onChange={(value) => setFilters((current) => ({ ...current, search: value }))}
          onEnter={applyFilters}
          placeholder="search…"
          width={150}
        />
      </Ribbon>

      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Products</h1>
            <p className="ws-sub">
              Add products, change prices and maintain outside costs. Every change is queued for the shop PC.
            </p>
          </div>
        </div>

        {loadError ? (
          <div className="ws-banner err">
            <span className="ws-grow">{loadError}</span>
            <button type="button" className="btnx sm" onClick={() => loadProducts(false)} disabled={loading}>
              Retry
            </button>
          </div>
        ) : null}

        <div className="ws-grid-wrap">
          <table className="ws-grid wsp-grid">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Is Service</th>
                <th>Category</th>
                <th>Is Active</th>
                <th className="num">Price</th>
                <th>UOM</th>
                <th>Costs</th>
                <th>Remark</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length ? (
                <tr>
                  <td colSpan={10}>
                    <div className="ws-empty">Loading products…</div>
                  </td>
                </tr>
              ) : null}
              {!loading && !rows.length && loadError ? (
                <tr>
                  <td colSpan={10}>
                    <div className="ws-empty">{loadError}</div>
                  </td>
                </tr>
              ) : null}
              {!loading && (rows.length > 0 || !loadError) && !filtered.length ? (
                <tr>
                  <td colSpan={10}>
                    <div className="ws-empty">No products found. Try another category or search.</div>
                  </td>
                </tr>
              ) : null}
              {filtered.map((row) => {
                const isSelected = selectedCode != null && String(selectedCode) === String(row.code);
                const costs = activeCostsText(row);
                return (
                  <tr
                    key={row.code}
                    className={`clickable ${isSelected ? "selected" : ""}`}
                    tabIndex={0}
                    aria-selected={isSelected}
                    onClick={() => setSelectedCode(String(row.code))}
                    onDoubleClick={() => openEdit(row)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        openEdit(row);
                      } else if (event.key === " ") {
                        event.preventDefault();
                        setSelectedCode(String(row.code));
                      }
                    }}
                  >
                    <td className="code">{clean(row.code)}</td>
                    <td>{clean(row.name) || "-"}</td>
                    <td>{row.is_service ? "Yes" : ""}</td>
                    <td>{clean(row.category) || <span className="muted">Uncategorized</span>}</td>
                    <td>
                      <span className={`badgex ${row.is_active === false ? "grey" : "green"}`}>
                        {row.is_active === false ? "No" : "Yes"}
                      </span>
                    </td>
                    <td className="num">{money(row.price)}</td>
                    <td>{clean(row.uom) || <span className="muted">-</span>}</td>
                    <td className="wrap wsp-costs-cell">
                      {costs ? costs : <span className="muted">No costs</span>}
                    </td>
                    <td className="wrap wsp-remark-cell">{clean(row.remark) || <span className="muted">-</span>}</td>
                    <td>
                      <Link
                        className="linkx"
                        href={`/products/${encodeURIComponent(row.code)}`}
                        onClick={(event) => event.stopPropagation()}
                        onDoubleClick={(event) => event.stopPropagation()}
                      >
                        Details
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="ws-foot">
          <div className="ws-foot-left">{rows.length} product(s)</div>
          <div className="ws-foot-right">
            Showing {filtered.length} of {rows.length}
          </div>
        </div>
      </div>

      {formDialog ? (
        <ProductFormModal
          open
          mode={formDialog.mode}
          product={formDialog.product}
          defaultCategory={defaultCategory}
          categories={categoryDatalist}
          uoms={uomDatalist}
          onClose={closeForm}
          onSaved={handleFormSaved}
        />
      ) : null}

      {costsProduct ? (
        <ProductCostsModal product={costsProduct} onClose={closeCosts} onChanged={reloadProducts} />
      ) : null}
    </div>
  );
}
