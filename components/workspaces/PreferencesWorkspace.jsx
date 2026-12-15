"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Modal from "../Modal";
import { Ribbon, RibbonButton, RibbonInput, RibbonSpacer } from "../Ribbon";
import { clean } from "../../lib/format";
import { toast } from "../../lib/toast";
import "../../app/ws-settings.css";

async function readJson(response) {
  try {
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

function errorFrom(data, response) {
  return data?.detail || data?.error || "Request failed";
}

const EMPTY_FORM = { description: "", type: 3, is_active: true };

export default function PreferencesWorkspace() {
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("category");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [rowBusy, setRowBusy] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [catRes, unitRes, prodRes] = await Promise.all([
        fetch("/api/data/preferences?type=3", { cache: "no-store" }),
        fetch("/api/data/preferences?type=2", { cache: "no-store" }),
        fetch("/api/data/products?all=1", { cache: "no-store" }),
      ]);
      const [catData, unitData, prodData] = await Promise.all([
        readJson(catRes),
        readJson(unitRes),
        readJson(prodRes),
      ]);
      if (!catRes.ok) setError(errorFrom(catData, catRes));
      else if (!unitRes.ok) setError(errorFrom(unitData, unitRes));
      else if (!prodRes.ok) setError(errorFrom(prodData, prodRes));
      setCategories(catRes.ok && Array.isArray(catData?.results) ? catData.results : []);
      setUnits(unitRes.ok && Array.isArray(unitData?.results) ? unitData.results : []);
      setProducts(prodRes.ok && Array.isArray(prodData?.results) ? prodData.results : []);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openNew(type) {
    setForm({ description: "", type, is_active: true });
    setFormError("");
    setDialog({ mode: "new", type, row: null });
  }

  function openEdit(row) {
    const type = Number(row.type) === 2 ? 2 : 3;
    setForm({ description: row.description || "", type, is_active: row.is_active !== false });
    setFormError("");
    setDialog({ mode: "edit", type, row });
  }

  function closeDialog() {
    if (saving) return;
    setDialog(null);
    setFormError("");
  }

  const isEdit = dialog?.mode === "edit";
  const dialogType = Number(form.type) === 2 ? 2 : 3;
  const dialogTitle = isEdit
    ? dialogType === 2
      ? "Edit unit"
      : "Edit category"
    : dialogType === 2
      ? "New unit"
      : "New category";

  async function save(event) {
    event?.preventDefault?.();
    if (!dialog || saving) return;
    const description = form.description.trim();
    if (!description) {
      setFormError("Name is required.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const isNew = dialog.mode === "new";
      const type = Number(form.type) === 2 ? 2 : 3;
      const body = isNew
        ? { description, type, is_active: Boolean(form.is_active) }
        : { description, is_active: Boolean(form.is_active) };
      const response = await fetch(
        isNew ? "/api/data/preferences" : `/api/data/preferences/${dialog.row.code}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        },
      );
      const data = await readJson(response);
      if (!response.ok) {
        const detail = errorFrom(data, response);
        setFormError(/already exists/i.test(detail) ? "That preference already exists." : detail);
        return;
      }
      setTab(dialogType === 2 ? "unit" : "category");
      toast("Saved.", "ok");
      setDialog(null);
      await load();
    } catch {
      setFormError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(row) {
    if (rowBusy !== null) return;
    const active = row.is_active !== false;
    setRowBusy(row.code);
    setError("");
    try {
      const response = await fetch(`/api/data/preferences/${row.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !active }),
        cache: "no-store",
      });
      const data = await readJson(response);
      if (!response.ok) {
        const detail = errorFrom(data, response);
        setError(detail);
        toast(detail, "bad");
        return;
      }
      toast("Saved.", "ok");
      await load();
    } catch {
      const message = "Could not reach the server.";
      setError(message);
      toast(message, "bad");
    } finally {
      setRowBusy(null);
    }
  }

  const needle = query.trim().toLowerCase();
  const activeRows = tab === "category" ? categories : units;
  const filteredRows = useMemo(
    () =>
      activeRows.filter((row) => !needle || clean(row.description).toLowerCase().includes(needle)),
    [activeRows, needle],
  );

  function productCount(type, description) {
    const field = Number(type) === 2 ? "uom" : "category";
    const wanted = clean(description).toLowerCase();
    return products.filter((product) => clean(product?.[field]).toLowerCase() === wanted).length;
  }

  return (
    <div className="ws">
      <Ribbon>
        <RibbonButton chrome="plus" label="New category" onClick={() => openNew(3)} />
        <RibbonButton chrome="plus" label="New unit" onClick={() => openNew(2)} />
        <RibbonButton chrome="refresh" label="Refresh" onClick={load} busy={loading} />
        <RibbonSpacer />
        <RibbonInput
          label="Search"
          width={170}
          value={query}
          onChange={setQuery}
          placeholder="Category or unit"
        />
      </Ribbon>

      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Preferences</h1>
            <p className="ws-sub">
              Product categories and units of measure used by products and filters. Renaming updates
              products and queues the change for the studio.
            </p>
          </div>
        </div>

        {error ? (
          <div className="ws-banner err" role="alert">
            {error}
          </div>
        ) : null}

        <div className="ws-tabs ws-tabs-wrap" role="tablist" aria-label="Preference lists">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "category"}
            className={`ws-tab${tab === "category" ? " active" : ""}`}
            onClick={() => setTab("category")}
          >
            Product categories ({categories.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "unit"}
            className={`ws-tab${tab === "unit" ? " active" : ""}`}
            onClick={() => setTab("unit")}
          >
            Units of measure ({units.length})
          </button>
        </div>

        <div className="ws-tab-panel" role="tabpanel">
          <div className="ws-grid-wrap">
            <table className="ws-grid">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th className="num">Products</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && !filteredRows.length ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="ws-empty">Loading…</div>
                    </td>
                  </tr>
                ) : null}
                {!loading && !filteredRows.length ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="ws-empty">Nothing here yet. Add the first one.</div>
                    </td>
                  </tr>
                ) : null}
                {filteredRows.map((row) => {
                  const active = row.is_active !== false;
                  const rowType = Number(row.type) === 2 ? 2 : 3;
                  return (
                    <tr key={`${rowType}-${row.code}-${row.description}`}>
                      <td className="code">{row.code}</td>
                      <td>{clean(row.description)}</td>
                      <td className="num">{productCount(rowType, row.description).toLocaleString("en-US")}</td>
                      <td>
                        <span className={`badgex ${active ? "green" : "grey"}`}>
                          {active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <div className="ws-row ws-row-tight">
                          <button type="button" className="btnx sm ghost" onClick={() => openEdit(row)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btnx sm ghost"
                            onClick={() => toggle(row)}
                            disabled={rowBusy === row.code}
                          >
                            {active ? "Disable" : "Enable"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ws-foot">
            <span>{filteredRows.length} item(s)</span>
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(dialog)}
        size="md"
        title={dialogTitle}
        onClose={closeDialog}
        busy={saving}
        footer={
          <>
            <button type="button" className="btnx ghost" onClick={closeDialog} disabled={saving}>
              Cancel
            </button>
            <span className="grow" />
            <button type="submit" form="pref-form" className="btnx primary" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          </>
        }
      >
        <form id="pref-form" onSubmit={save} noValidate>
          {formError ? (
            <div className="ws-banner err" role="alert">
              {formError}
            </div>
          ) : null}
          <div className="formx-grid">
            <div className="formx-field">
              <label htmlFor="pref-type">Type</label>
              <select
                id="pref-type"
                className="inputx"
                value={String(dialogType)}
                disabled={isEdit}
                onChange={(event) =>
                  setForm((current) => ({ ...current, type: Number(event.target.value) }))
                }
              >
                <option value="3">Product category</option>
                <option value="2">Unit of measurement</option>
              </select>
            </div>
            <div className="formx-field">
              <label htmlFor="pref-name">Name</label>
              <input
                id="pref-name"
                className="inputx"
                value={form.description}
                maxLength={200}
                required
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
              />
            </div>
            <div className="formx-field span2">
              <label className="formx-check">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_active)}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, is_active: event.target.checked }))
                  }
                />
                Active
              </label>
              {isEdit ? (
                <span className="formx-hint">
                  Renaming updates every product with this name and queues the change for the studio.
                </span>
              ) : null}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
