"use client";

import { useEffect, useState } from "react";

import Modal from "../Modal";
import { toast } from "../../lib/toast";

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

function numberOr(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildPayload(parentForm, draft) {
  const merged = {
    ...(parentForm || {}),
    lunch_enabled: Boolean(draft?.lunch_enabled),
    bonus_enabled: Boolean(draft?.bonus_enabled),
    bonus_rules: draft?.bonus_rules || [],
  };
  return {
    company_name: String(merged.company_name ?? ""),
    openrouter_api_key: String(merged.openrouter_api_key ?? ""),
    openrouter_model: String(merged.openrouter_model ?? ""),
    payproof_api_key: String(merged.payproof_api_key ?? ""),
    payproof_signing_secret: String(merged.payproof_signing_secret ?? ""),
    payproof_admin_api_key: String(merged.payproof_admin_api_key ?? ""),
    payproof_employee_id: Math.max(0, Math.trunc(numberOr(merged.payproof_employee_id, 0))),
    telegram_bot_token: String(merged.telegram_bot_token ?? ""),
    telegram_admin_username: String(merged.telegram_admin_username ?? ""),
    telegram_chat_id: String(merged.telegram_chat_id ?? ""),
    photo_retention_days: Math.max(1, Math.trunc(numberOr(merged.photo_retention_days, 1))),
    credit_min_percent: numberOr(merged.credit_min_percent, 0),
    big_order_threshold: numberOr(merged.big_order_threshold, 0),
    big_order_min_percent: numberOr(merged.big_order_min_percent, 0),
    lunch_enabled: Boolean(merged.lunch_enabled),
    lunch_amount: numberOr(merged.lunch_amount, 0),
    bonus_enabled: Boolean(merged.bonus_enabled),
    bonus_rules: (merged.bonus_rules || []).map((rule, index) => ({
      threshold_photos: Math.max(0, Math.trunc(numberOr(rule?.threshold_photos, 0))),
      amount: numberOr(rule?.amount, 0),
      label: String(rule?.label ?? "").trim() || "Cameraman bonus",
      is_active: rule?.is_active !== false,
      sort_order: index,
    })),
  };
}

export default function BusinessRulesDialog({ open, form, onClose, onSaved }) {
  const [draft, setDraft] = useState({ lunch_enabled: false, bonus_enabled: false, bonus_rules: [] });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft({
      lunch_enabled: Boolean(form?.lunch_enabled),
      bonus_enabled: Boolean(form?.bonus_enabled),
      bonus_rules: (form?.bonus_rules || []).map((rule) => ({
        threshold_photos: rule?.threshold_photos ?? 0,
        amount: rule?.amount ?? 0,
        label: rule?.label ?? "",
        is_active: rule?.is_active !== false,
      })),
    });
    setError("");
    setSaving(false);
  }, [open, form]);

  function updateRule(index, key, value) {
    setDraft((current) => ({
      ...current,
      bonus_rules: current.bonus_rules.map((rule, i) =>
        i === index ? { ...rule, [key]: value } : rule,
      ),
    }));
  }

  function removeRule(index) {
    setDraft((current) => ({
      ...current,
      bonus_rules: current.bonus_rules.filter((_, i) => i !== index),
    }));
  }

  function addTier() {
    setError("");
    setDraft((current) => ({
      ...current,
      bonus_rules: [
        ...current.bonus_rules,
        { threshold_photos: 30, amount: 100, label: "Cameraman bonus", is_active: true },
      ],
    }));
  }

  async function save(event) {
    event?.preventDefault?.();
    if (saving) return;
    const rules = draft.bonus_rules || [];
    for (const rule of rules) {
      const rawPhotos = rule?.threshold_photos;
      const photos = Number(rawPhotos);
      if (
        rawPhotos === "" ||
        rawPhotos === null ||
        rawPhotos === undefined ||
        !Number.isFinite(photos) ||
        !Number.isInteger(photos) ||
        photos < 0
      ) {
        setError("Photo threshold must be a whole number.");
        return;
      }
      const amountText = String(rule?.amount ?? "").trim();
      const amount = Number(amountText);
      if (!amountText || !Number.isFinite(amount) || amount < 0) {
        setError("Bonus amount is not valid.");
        return;
      }
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/data/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(form, draft)),
        cache: "no-store",
      });
      const data = await readJson(response);
      if (!response.ok) {
        setError(errorFrom(data, response));
        return;
      }
      onSaved?.(data);
      toast("Saved to the server. The shop app picks it up on sync.", "ok");
      onClose?.();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  function close() {
    if (saving) return;
    onClose?.();
  }

  return (
    <Modal
      open={open}
      size="lg"
      title="Business rules"
      onClose={close}
      busy={saving}
      footer={
        <>
          <button type="button" className="btnx ghost" onClick={close} disabled={saving}>
            Cancel
          </button>
          <span className="grow" />
          <button type="submit" form="business-rules-form" className="btnx primary" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <form id="business-rules-form" onSubmit={save} noValidate>
        <p className="br-intro">
          A bonus triggers when the sale quantity is at least the photo threshold. The highest
          matching tier is used once per sale.
        </p>

        {error ? (
          <div className="ws-banner err" role="alert">
            {error}
          </div>
        ) : null}

        <div className="br-checks">
          <label className="formx-check">
            <input
              type="checkbox"
              checked={Boolean(draft.lunch_enabled)}
              onChange={(event) =>
                setDraft((current) => ({ ...current, lunch_enabled: event.target.checked }))
              }
            />
            Lunch enabled
          </label>
          <label className="formx-check">
            <input
              type="checkbox"
              checked={Boolean(draft.bonus_enabled)}
              onChange={(event) =>
                setDraft((current) => ({ ...current, bonus_enabled: event.target.checked }))
              }
            />
            Cameraman bonus enabled
          </label>
        </div>

        <div className="br-grid-wrap">
          <table className="br-grid">
            <thead>
              <tr>
                <th>Photos (at least)</th>
                <th>Bonus (ETB)</th>
                <th>Label</th>
                <th className="br-active">Active</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {!(draft.bonus_rules || []).length ? (
                <tr>
                  <td colSpan={5} className="br-empty">
                    No bonus tiers yet. Use “Add tier” to create one.
                  </td>
                </tr>
              ) : null}
              {(draft.bonus_rules || []).map((rule, index) => (
                <tr key={index}>
                  <td>
                    <input
                      className="inputx br-photos"
                      type="number"
                      min={0}
                      step={1}
                      value={rule.threshold_photos ?? ""}
                      aria-label={`Photo threshold tier ${index + 1}`}
                      onChange={(event) => updateRule(index, "threshold_photos", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="inputx br-amount"
                      type="number"
                      min={0}
                      step="0.01"
                      value={rule.amount ?? ""}
                      aria-label={`Bonus amount tier ${index + 1}`}
                      onChange={(event) => updateRule(index, "amount", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="inputx br-label"
                      type="text"
                      maxLength={120}
                      value={rule.label ?? ""}
                      aria-label={`Bonus label tier ${index + 1}`}
                      onChange={(event) => updateRule(index, "label", event.target.value)}
                    />
                  </td>
                  <td className="br-active">
                    <label className="formx-check">
                      <input
                        type="checkbox"
                        checked={rule.is_active !== false}
                        aria-label={`Tier ${index + 1} active`}
                        onChange={(event) => updateRule(index, "is_active", event.target.checked)}
                      />
                    </label>
                  </td>
                  <td className="br-remove">
                    <button
                      type="button"
                      className="btnx danger sm"
                      onClick={() => removeRule(index)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="br-add-row">
          <button type="button" className="btnx ghost" onClick={addTier}>
            Add tier
          </button>
          <span className="formx-hint">
            A tier is paid only when the sale quantity reaches its photo threshold.
          </span>
        </div>
      </form>
    </Modal>
  );
}
