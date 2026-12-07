"use client";

import { useState } from "react";

export default function SettingsForm({ initial }) {
  const [form, setForm] = useState({ ...initial, bonus_rules: initial?.bonus_rules || [] });
  const [status, setStatus] = useState("");

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateRule(index, key, value) {
    setForm((current) => {
      const rules = [...(current.bonus_rules || [])];
      rules[index] = { ...rules[index], [key]: value };
      return { ...current, bonus_rules: rules };
    });
  }

  function addRule() {
    setForm((current) => ({
      ...current,
      bonus_rules: [...(current.bonus_rules || []), { threshold_photos: 30, amount: 100, label: "Cameraman bonus", is_active: true, sort_order: (current.bonus_rules || []).length }],
    }));
  }

  function removeRule(index) {
    setForm((current) => ({
      ...current,
      bonus_rules: (current.bonus_rules || []).filter((_, i) => i !== index),
    }));
  }

  async function save(event) {
    event.preventDefault();
    setStatus("Saving…");
    const response = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await response.json();
    if (!response.ok) {
      setStatus(data.detail || "Could not save.");
      return;
    }
    setForm(data);
    setStatus("Saved.");
  }

  return (
    <form className="settings-form" onSubmit={save}>
      <div className="field">
        <label>Company name</label>
        <input className="input" value={form.company_name || ""} onChange={(e) => update("company_name", e.target.value)} />
      </div>
      <h2 className="card-title" style={{ marginTop: 18 }}>Buna Bank receipt reader (OpenRouter)</h2>
      <div className="field">
        <label>OpenRouter API key</label>
        <input className="input" type="password" autoComplete="off" value={form.openrouter_api_key || ""} onChange={(e) => update("openrouter_api_key", e.target.value)} />
        <span className="field-hint">Used only on the server to read uploaded Buna Bank receipts. Keep it private.</span>
      </div>
      <div className="field">
        <label>Model</label>
        <input className="input" value={form.openrouter_model || "google/gemini-2.5-flash-lite"} onChange={(e) => update("openrouter_model", e.target.value)} />
      </div>
      <h2 className="card-title" style={{ marginTop: 18 }}>PayProof</h2>
      <div className="field">
        <label>PayProof API key</label>
        <input className="input" value={form.payproof_api_key || ""} onChange={(e) => update("payproof_api_key", e.target.value)} />
      </div>
      <div className="field">
        <label>PayProof key for cash transfers (admin account)</label>
        <input className="input" value={form.payproof_admin_api_key || ""} onChange={(e) => update("payproof_admin_api_key", e.target.value)} />
      </div>
      <div className="field">
        <label>PayProof signing secret (webhook)</label>
        <input className="input" value={form.payproof_signing_secret || ""} onChange={(e) => update("payproof_signing_secret", e.target.value)} />
      </div>
      <div className="field">
        <label>PayProof employee id</label>
        <input
          className="input"
          type="number"
          value={form.payproof_employee_id || 0}
          onChange={(e) => update("payproof_employee_id", Number(e.target.value))}
        />
      </div>
      <div className="field">
        <label>Telegram bot token</label>
        <input className="input" value={form.telegram_bot_token || ""} onChange={(e) => update("telegram_bot_token", e.target.value)} />
      </div>
      <div className="field">
        <label>Telegram admin username</label>
        <input
          className="input"
          placeholder="@username"
          value={form.telegram_admin_username || ""}
          onChange={(e) => update("telegram_admin_username", e.target.value)}
        />
      </div>
      <div className="field">
        <label>Telegram chat id (filled automatically by the bot)</label>
        <input className="input" value={form.telegram_chat_id || ""} onChange={(e) => update("telegram_chat_id", e.target.value)} />
      </div>
      <div className="field">
        <label>Photo retention on the server (days)</label>
        <input
          className="input"
          type="number"
          min="1"
          value={form.photo_retention_days || 12}
          onChange={(e) => update("photo_retention_days", Number(e.target.value))}
        />
      </div>
      <h2 className="card-title" style={{ marginTop: 18 }}>Credit and big orders</h2>
      <div className="field">
        <label>Minimum received on a normal credit sale (%)</label>
        <input className="input" type="number" step="0.01" value={form.credit_min_percent ?? 60} onChange={(e) => update("credit_min_percent", Number(e.target.value))} />
      </div>
      <div className="field">
        <label>Big-order threshold (ETB)</label>
        <input className="input" type="number" step="0.01" value={form.big_order_threshold ?? 10000} onChange={(e) => update("big_order_threshold", Number(e.target.value))} />
      </div>
      <div className="field">
        <label>Minimum received on a big order (%)</label>
        <input className="input" type="number" step="0.01" value={form.big_order_min_percent ?? 20} onChange={(e) => update("big_order_min_percent", Number(e.target.value))} />
      </div>

      <h2 className="card-title" style={{ marginTop: 18 }}>Daily lunch</h2>
      <div className="field" style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <label style={{ margin: 0 }}>
          <input type="checkbox" checked={!!form.lunch_enabled} onChange={(e) => update("lunch_enabled", e.target.checked)} /> Allow one lunch cost per shop per day
        </label>
      </div>
      <div className="field">
        <label>Lunch amount (ETB)</label>
        <input className="input" type="number" step="0.01" value={form.lunch_amount ?? 100} onChange={(e) => update("lunch_amount", Number(e.target.value))} />
      </div>

      <h2 className="card-title" style={{ marginTop: 18 }}>Cameraman photo bonus</h2>
      <div className="field" style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <label style={{ margin: 0 }}>
          <input type="checkbox" checked={!!form.bonus_enabled} onChange={(e) => update("bonus_enabled", e.target.checked)} /> Record the highest matching bonus on a sale
        </label>
      </div>
      {(form.bonus_rules || []).map((rule, index) => (
        <div key={index} style={{ display: "flex", gap: 8, alignItems: "end", marginBottom: 10, flexWrap: "wrap" }}>
          <div className="field" style={{ margin: 0 }}>
            <label>Photos over</label>
            <input className="input" type="number" value={rule.threshold_photos ?? 0} onChange={(e) => updateRule(index, "threshold_photos", Number(e.target.value))} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label>Bonus (ETB)</label>
            <input className="input" type="number" step="0.01" value={rule.amount ?? 0} onChange={(e) => updateRule(index, "amount", Number(e.target.value))} />
          </div>
          <div className="field" style={{ margin: 0, minWidth: 220 }}>
            <label>Label</label>
            <input className="input" value={rule.label || ""} onChange={(e) => updateRule(index, "label", e.target.value)} />
          </div>
          <label style={{ marginBottom: 8 }}>
            <input type="checkbox" checked={rule.is_active !== false} onChange={(e) => updateRule(index, "is_active", e.target.checked)} /> Active
          </label>
          <button className="btn ghost" type="button" style={{ marginBottom: 1 }} onClick={() => removeRule(index)}>Remove</button>
        </div>
      ))}
      <button className="btn ghost" type="button" onClick={addRule}>Add bonus tier</button>

      <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 18 }}>
        <button className="btn primary" type="submit">Save settings</button>
        <span className="toast">{status}</span>
      </div>
    </form>
  );
}
