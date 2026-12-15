"use client";

import { useEffect, useState } from "react";

import Modal from "../Modal";
import { clean } from "../../lib/format";
import { toast } from "../../lib/toast";

function blankForm(defaultCategory = "") {
  return {
    code: "",
    name: "",
    category: defaultCategory || "",
    uom: "",
    price: "",
    remark: "",
    initial_stock: "",
    is_active: true,
    is_service: false,
  };
}

function formFromProduct(product) {
  return {
    code: product?.code || "",
    name: product?.name || "",
    category: product?.category || "",
    uom: product?.uom || "",
    price: product?.price ?? "",
    remark: product?.remark || "",
    initial_stock: "",
    is_active: product?.is_active !== false,
    is_service: Boolean(product?.is_service),
  };
}

export default function ProductFormModal({
  open,
  mode = "new",
  product = null,
  defaultCategory = "",
  categories = [],
  uoms = [],
  onClose,
  onSaved,
}) {
  const isEdit = mode === "edit" && Boolean(product);
  const [form, setForm] = useState(() => (isEdit ? formFromProduct(product) : blankForm(defaultCategory)));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(isEdit ? formFromProduct(product) : blankForm(defaultCategory));
    setError("");
    setBusy(false);
  }, [open, mode, product, defaultCategory, isEdit]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");

    const name = form.name.trim();
    if (!name) {
      setError("Name is required.");
      return;
    }
    const price = form.price === "" ? 0 : Number(form.price);
    if (!Number.isFinite(price) || price < 0) {
      setError("Price must be a number of 0 or more.");
      return;
    }
    let initialStock = 0;
    if (!isEdit) {
      initialStock = form.initial_stock === "" ? 0 : Number(form.initial_stock);
      if (!Number.isFinite(initialStock) || initialStock < 0) {
        setError("Initial stock must be a number of 0 or more.");
        return;
      }
    }

    const body = {
      name,
      category: form.category.trim(),
      uom: form.uom.trim(),
      price,
      remark: form.remark.trim(),
      is_active: Boolean(form.is_active),
      is_service: Boolean(form.is_service),
    };
    if (isEdit) {
      // code is immutable on edit
    } else {
      const code = form.code.trim();
      if (code) body.code = code;
      body.initial_stock = initialStock;
    }

    setBusy(true);
    try {
      const response = await fetch(
        isEdit ? `/api/data/products/${encodeURIComponent(product.code)}` : "/api/data/products",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError((data && (data.detail || data.error)) || "Request failed");
        setBusy(false);
        return;
      }
      const changeId = data?.change_id;
      toast(changeId != null ? `Server accepted #${changeId} — waiting for the studio` : "Saved.", "ok");
      setBusy(false);
      onSaved?.(data, mode);
    } catch {
      setError("Request failed");
      setBusy(false);
    }
  }

  const title = isEdit ? `Edit Product — ${clean(product?.name) || product?.code || ""}` : "New Product";

  return (
    <Modal open={open} size="lg" title={title} onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate>
        <div className="formx-grid">
          {isEdit ? (
            <div className="formx-field">
              <label className="formx-label" htmlFor="pf-code">
                Code
              </label>
              <input id="pf-code" className="inputx" value={form.code} disabled readOnly />
            </div>
          ) : (
            <div className="formx-field">
              <label className="formx-label" htmlFor="pf-code">
                Code
              </label>
              <input
                id="pf-code"
                className="inputx"
                value={form.code}
                onChange={(event) => update("code", event.target.value)}
                placeholder="Auto (WEB-###)"
                autoComplete="off"
              />
            </div>
          )}

          <div className="formx-field">
            <label className="formx-label" htmlFor="pf-category">
              Category
            </label>
            <input
              id="pf-category"
              className="inputx"
              list="product-category-options"
              value={form.category}
              onChange={(event) => update("category", event.target.value)}
              placeholder="Choose or type a category"
              autoComplete="off"
            />
            <datalist id="product-category-options">
              {categories.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div className="formx-field span2">
            <label className="formx-label" htmlFor="pf-name">
              Name
            </label>
            <input
              id="pf-name"
              className="inputx"
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="Product name"
              autoComplete="off"
            />
          </div>

          <div className="formx-field">
            <label className="formx-label" htmlFor="pf-uom">
              Unit of measure
            </label>
            <input
              id="pf-uom"
              className="inputx"
              list="product-uom-options"
              value={form.uom}
              onChange={(event) => update("uom", event.target.value)}
              placeholder="Choose or type a unit"
              autoComplete="off"
            />
            <datalist id="product-uom-options">
              {uoms.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div className="formx-field">
            <label className="formx-label" htmlFor="pf-price">
              Price
            </label>
            <input
              id="pf-price"
              className="inputx"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={form.price}
              onChange={(event) => update("price", event.target.value)}
              placeholder="0.00"
              style={{ textAlign: "right" }}
            />
          </div>

          {!isEdit ? (
            <div className="formx-field">
              <label className="formx-label" htmlFor="pf-initial">
                Initial stock
              </label>
              <input
                id="pf-initial"
                className="inputx"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={form.initial_stock}
                onChange={(event) => update("initial_stock", event.target.value)}
                placeholder="0"
                style={{ textAlign: "right" }}
              />
              <span className="formx-hint">Creates opening stock and queues it to the studio.</span>
            </div>
          ) : null}

          <div className="formx-field span2">
            <label className="formx-label" htmlFor="pf-remark">
              Remark
            </label>
            <textarea
              id="pf-remark"
              className="inputx"
              rows={2}
              value={form.remark}
              onChange={(event) => update("remark", event.target.value)}
              placeholder="Optional note"
            />
          </div>

          <div className="formx-field span2">
            <span className="formx-label">Options</span>
            <div className="ws-row">
              <label className="formx-check">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(event) => update("is_active", event.target.checked)}
                />
                Is Active
              </label>
              <label className="formx-check">
                <input
                  type="checkbox"
                  checked={form.is_service}
                  onChange={(event) => update("is_service", event.target.checked)}
                />
                Is Service
              </label>
            </div>
          </div>
        </div>

        <div className="formx-actions">
          <button type="submit" className="btnx primary" disabled={busy}>
            {busy ? "Saving…" : isEdit ? "Save changes" : "Save product"}
          </button>
          <button type="button" className="btnx" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          {error ? (
            <span className="formx-error" role="alert">
              {error}
            </span>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
