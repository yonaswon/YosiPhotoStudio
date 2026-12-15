"use client";

import { useMemo, useState } from "react";

import Modal from "../Modal";
import { clean, qty } from "../../lib/format";

function selectableProducts(products) {
  return (products || []).filter((product) => !product.is_service);
}

function productGroups(products) {
  const groups = new Map();
  for (const product of products) {
    const key = clean(product.category) || "Uncategorized";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(product);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, items]) => ({
      name,
      items: [...items].sort((a, b) => clean(a.name).localeCompare(clean(b.name))),
    }));
}

function ProductSelect({ id, value, onChange, products, disabled = false }) {
  const groups = useMemo(() => productGroups(products), [products]);
  return (
    <select
      id={id}
      className="inputx"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      required
    >
      <option value="">Select a product</option>
      {groups.map((group) => (
        <optgroup key={group.name} label={group.name}>
          {group.items.map((product) => (
            <option key={product.code} value={product.code}>
              {clean(product.name)} ({product.code})
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function DialogError({ message }) {
  if (!message) return null;
  return (
    <div className="ws-banner err stk-inline-error" role="alert">
      {message}
    </div>
  );
}

function initialProductCode(products, defaultCode) {
  if (!defaultCode) return "";
  return products.some((product) => product.code === defaultCode) ? defaultCode : "";
}

export function AddStockDialog({ open, products = [], defaultCode = "", onClose, onSaved }) {
  const selectable = useMemo(() => selectableProducts(products), [products]);
  const [productCode, setProductCode] = useState(() => initialProductCode(selectable, defaultCode));
  const [quantity, setQuantity] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [reference, setReference] = useState("");
  const [remark, setRemark] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!productCode) {
      setError("Select a product first.");
      return;
    }
    const amount = Number(quantity);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a quantity greater than zero.");
      return;
    }
    const price = unitPrice === "" ? 0 : Number(unitPrice);
    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid unit price (0 or more).");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/data/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_code: productCode,
          quantity: amount,
          unit_price: price,
          kind: "purchase",
          reference: reference.trim() || "web",
          note: remark.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.detail || data.error || "Request failed");
        setBusy(false);
        return;
      }
      setBusy(false);
      onSaved?.(data, productCode);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Add Stock"
      size="md"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" className="btnx" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <span className="grow" />
          <button type="submit" form="stk-add-form" className="btnx primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <form id="stk-add-form" onSubmit={handleSubmit} noValidate>
        <p className="stk-dialog-intro">Adds stock and sends the movement to the shop PC.</p>
        <div className="formx-grid">
          <div className="formx-field span2">
            <label htmlFor="stk-add-product">Product</label>
            <ProductSelect
              id="stk-add-product"
              value={productCode}
              onChange={setProductCode}
              products={selectable}
              disabled={busy}
            />
          </div>
          <div className="formx-field">
            <label htmlFor="stk-add-qty">Quantity</label>
            <input
              id="stk-add-qty"
              className="inputx"
              style={{ textAlign: "right" }}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              disabled={busy}
              required
            />
          </div>
          <div className="formx-field">
            <label htmlFor="stk-add-price">Unit Price</label>
            <input
              id="stk-add-price"
              className="inputx"
              style={{ textAlign: "right" }}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="optional cost per unit"
              value={unitPrice}
              onChange={(event) => setUnitPrice(event.target.value)}
              disabled={busy}
            />
          </div>
          <div className="formx-field span2">
            <label htmlFor="stk-add-ref">Reference</label>
            <input
              id="stk-add-ref"
              className="inputx"
              type="text"
              placeholder="e.g. supplier/invoice"
              maxLength={120}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              disabled={busy}
            />
          </div>
          <div className="formx-field span2">
            <label htmlFor="stk-add-remark">Remark</label>
            <textarea
              id="stk-add-remark"
              className="inputx"
              rows={2}
              maxLength={400}
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
              disabled={busy}
            />
          </div>
        </div>
        <DialogError message={error} />
      </form>
    </Modal>
  );
}

export function AdjustStockDialog({ open, products = [], stockRows = [], defaultCode = "", onClose, onSaved }) {
  const selectable = useMemo(() => selectableProducts(products), [products]);
  const availableByCode = useMemo(() => {
    const map = new Map();
    for (const row of stockRows || []) {
      const value = Number(row.quantity);
      map.set(row.code, Number.isFinite(value) ? value : 0);
    }
    return map;
  }, [stockRows]);
  const unitPriceByCode = useMemo(() => {
    const map = new Map();
    for (const row of stockRows || []) {
      map.set(row.code, Number(row.unit_price) || 0);
    }
    return map;
  }, [stockRows]);
  const [productCode, setProductCode] = useState(() => initialProductCode(selectable, defaultCode));
  const [decrease, setDecrease] = useState("0");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const available = productCode && availableByCode.has(productCode) ? availableByCode.get(productCode) : 0;
  const decreaseNumber = Number(decrease);
  const dec = Number.isFinite(decreaseNumber) ? decreaseNumber : 0;
  const preview = Math.round((available - dec) * 1000) / 1000;
  const over = dec > available;

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!productCode) {
      setError("Select a product first.");
      return;
    }
    const amount = Number(decrease);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (amount > available) {
      setError(`You cannot decrease more than the available stock (${qty(available)}).`);
      return;
    }
    const nextStock = Math.round((available - amount) * 1000) / 1000;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Decrease ${productCode} by ${qty(amount)}?\n\nStock will go from ${qty(available)} to ${qty(nextStock)}.`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/data/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_code: productCode,
          quantity: -amount,
          unit_price: unitPriceByCode.get(productCode) || 0,
          kind: "correction",
          note: reason,
          reference: "adjustment",
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.detail || data.error || "Request failed");
        setBusy(false);
        return;
      }
      setBusy(false);
      onSaved?.(data, productCode);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Stock adjustment - decrease"
      size="md"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" className="btnx" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <span className="grow" />
          <button type="submit" form="stk-adjust-form" className="btnx primary" disabled={busy}>
            {busy ? "Saving…" : "Decrease stock"}
          </button>
        </>
      }
    >
      <form id="stk-adjust-form" onSubmit={handleSubmit} noValidate>
        <h3 className="stk-dialog-heading">Decrease stock</h3>
        <p className="stk-dialog-caption">
          The server stock and the studio PC stock will both be reduced.
        </p>
        <div className="formx-grid">
          <div className="formx-field span2">
            <label htmlFor="stk-adjust-product">Product</label>
            <ProductSelect
              id="stk-adjust-product"
              value={productCode}
              onChange={setProductCode}
              products={selectable}
              disabled={busy}
            />
            <div className="stk-available">
              Available: <strong>{qty(available)}</strong>
            </div>
          </div>
          <div className="formx-field">
            <label htmlFor="stk-adjust-qty">Decrease by</label>
            <input
              id="stk-adjust-qty"
              className="inputx"
              style={{ textAlign: "right" }}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={decrease}
              onChange={(event) => setDecrease(event.target.value)}
              disabled={busy}
            />
            <div className={`stk-preview ${over ? "value-neg" : ""}`} aria-live="polite">
              New stock: {qty(preview)}
            </div>
          </div>
          <div className="formx-field">
            <label htmlFor="stk-adjust-reason">Reason</label>
            <input
              id="stk-adjust-reason"
              className="inputx"
              type="text"
              maxLength={400}
              placeholder="e.g. damaged or correction"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={busy}
            />
          </div>
        </div>
        <DialogError message={error} />
      </form>
    </Modal>
  );
}
