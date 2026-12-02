"use client";

import { useState } from "react";

export default function SettingsForm({ initial }) {
  const [form, setForm] = useState(initial);
  const [status, setStatus] = useState("");

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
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
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button className="btn primary" type="submit">Save settings</button>
        <span className="toast">{status}</span>
      </div>
    </form>
  );
}
