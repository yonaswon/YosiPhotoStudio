"use client";

import { useCallback, useEffect, useState } from "react";

import ChromeIcon from "../ChromeIcon";
import { Ribbon, RibbonButton, RibbonSep } from "../Ribbon";
import { toast } from "../../lib/toast";
import BusinessRulesDialog from "./BusinessRulesDialog";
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

function numberOr(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeSettings(data) {
  const source = data && typeof data === "object" ? data : {};
  return {
    company_name: source.company_name ?? "",
    openrouter_api_key: source.openrouter_api_key ?? "",
    openrouter_model: source.openrouter_model ?? "",
    payproof_api_key: source.payproof_api_key ?? "",
    payproof_signing_secret: source.payproof_signing_secret ?? "",
    payproof_admin_api_key: source.payproof_admin_api_key ?? "",
    payproof_employee_id: source.payproof_employee_id ?? 0,
    telegram_bot_token: source.telegram_bot_token ?? "",
    telegram_admin_username: source.telegram_admin_username ?? "",
    telegram_chat_id: source.telegram_chat_id ?? "",
    photo_retention_days: source.photo_retention_days ?? 12,
    credit_min_percent: source.credit_min_percent ?? 60,
    big_order_threshold: source.big_order_threshold ?? 10000,
    big_order_min_percent: source.big_order_min_percent ?? 20,
    lunch_enabled: Boolean(source.lunch_enabled),
    lunch_amount: source.lunch_amount ?? 100,
    bonus_enabled: Boolean(source.bonus_enabled),
    bonus_rules: Array.isArray(source.bonus_rules)
      ? source.bonus_rules.map((rule, index) => ({
          threshold_photos: rule?.threshold_photos ?? 0,
          amount: rule?.amount ?? 0,
          label: rule?.label ?? "",
          is_active: rule?.is_active !== false,
          sort_order: rule?.sort_order ?? index,
        }))
      : [],
  };
}

function cloneSettings(settings) {
  return {
    ...settings,
    bonus_rules: (settings.bonus_rules || []).map((rule) => ({ ...rule })),
  };
}

function buildPayload(form) {
  return {
    company_name: String(form.company_name ?? ""),
    openrouter_api_key: String(form.openrouter_api_key ?? ""),
    openrouter_model: String(form.openrouter_model ?? ""),
    payproof_api_key: String(form.payproof_api_key ?? ""),
    payproof_signing_secret: String(form.payproof_signing_secret ?? ""),
    payproof_admin_api_key: String(form.payproof_admin_api_key ?? ""),
    payproof_employee_id: Math.max(0, Math.trunc(numberOr(form.payproof_employee_id, 0))),
    telegram_bot_token: String(form.telegram_bot_token ?? ""),
    telegram_admin_username: String(form.telegram_admin_username ?? ""),
    telegram_chat_id: String(form.telegram_chat_id ?? ""),
    photo_retention_days: Math.max(1, Math.trunc(numberOr(form.photo_retention_days, 1))),
    credit_min_percent: numberOr(form.credit_min_percent, 0),
    big_order_threshold: numberOr(form.big_order_threshold, 0),
    big_order_min_percent: numberOr(form.big_order_min_percent, 0),
    lunch_enabled: Boolean(form.lunch_enabled),
    lunch_amount: numberOr(form.lunch_amount, 0),
    bonus_enabled: Boolean(form.bonus_enabled),
    bonus_rules: (form.bonus_rules || []).map((rule, index) => ({
      threshold_photos: Math.max(0, Math.trunc(numberOr(rule?.threshold_photos, 0))),
      amount: numberOr(rule?.amount, 0),
      label: String(rule?.label ?? "").trim() || "Cameraman bonus",
      is_active: rule?.is_active !== false,
      sort_order: index,
    })),
  };
}

function SecretInput({ id, label, value, onChange, hint, disabled, placeholder = "Not set" }) {
  const [show, setShow] = useState(false);
  return (
    <div className="formx-field">
      <label htmlFor={id}>{label}</label>
      <div className="secret-wrap">
        <input
          id={id}
          className="inputx"
          type={show ? "text" : "password"}
          value={value ?? ""}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="btnx ghost secret-eye"
          onClick={() => setShow((current) => !current)}
          aria-label={show ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={show}
          title={show ? "Hide" : "Show"}
          disabled={disabled}
        >
          <ChromeIcon name={show ? "eyeOff" : "eye"} size={16} />
        </button>
      </div>
      {hint ? <span className="formx-hint">{hint}</span> : null}
    </div>
  );
}

function stationsFrom(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

export default function IntegrationsWorkspace() {
  const [form, setForm] = useState(() => normalizeSettings({}));
  const [initial, setInitial] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState({ tone: "", text: "" });
  const [testState, setTestState] = useState({ tone: "", text: "Not tested yet." });
  const [syncState, setSyncState] = useState({ tone: "", text: "Not tested yet." });
  const [testingPayproof, setTestingPayproof] = useState(false);
  const [testingSync, setTestingSync] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/data/settings", { cache: "no-store" });
      const data = await readJson(response);
      if (!response.ok) {
        setError(errorFrom(data, response));
        return;
      }
      const normalized = normalizeSettings(data);
      setForm(normalized);
      setInitial(cloneSettings(normalized));
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function revert() {
    if (!initial || saving) return;
    setForm(cloneSettings(initial));
    setError("");
    setStatus({ tone: "", text: "" });
    toast("Changes reverted.", "info");
  }

  async function save(event) {
    event?.preventDefault?.();
    if (saving || loading || !initial) return;
    setSaving(true);
    setError("");
    setStatus({ tone: "", text: "Saving…" });
    try {
      const response = await fetch("/api/data/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(form)),
        cache: "no-store",
      });
      const data = await readJson(response);
      if (!response.ok) {
        const detail = errorFrom(data, response);
        setError(detail);
        setStatus({ tone: "err", text: detail });
        toast(detail, "bad");
        return;
      }
      if (data && typeof data === "object" && !Array.isArray(data) && ("company_name" in data || "bonus_rules" in data)) {
        const normalized = normalizeSettings(data);
        setForm(normalized);
        setInitial(cloneSettings(normalized));
      } else {
        await load();
      }
      setStatus({ tone: "ok", text: "Saved." });
      toast("Saved. The shop app picks it up on sync.", "ok");
    } catch {
      const message = "Could not reach the server.";
      setError(message);
      setStatus({ tone: "err", text: message });
      toast(message, "bad");
    } finally {
      setSaving(false);
    }
  }

  const handleRulesSaved = useCallback(
    (data) => {
      if (
        data &&
        typeof data === "object" &&
        !Array.isArray(data) &&
        ("company_name" in data || "bonus_rules" in data)
      ) {
        const normalized = normalizeSettings(data);
        setForm(normalized);
        setInitial(cloneSettings(normalized));
      } else {
        load();
      }
      setError("");
      setStatus({ tone: "ok", text: "Saved." });
    },
    [load],
  );

  async function testPayproof() {
    if (testingPayproof) return;
    setTestingPayproof(true);
    setTestState({ tone: "", text: "Testing PayProof connection…" });
    try {
      let response = await fetch("/api/data/integrations/test-payproof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        cache: "no-store",
      });
      let data = await readJson(response);
      if (response.status === 404 || response.status === 405) {
        response = await fetch("/api/data/proofs/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pages: 1, page_size: 1 }),
          cache: "no-store",
        });
        data = await readJson(response);
        if (!response.ok) {
          const message = errorFrom(data, response);
          setTestState({ tone: "err", text: message });
          toast(message, "bad");
          return;
        }
        const synced = Number(data?.synced ?? data?.count ?? data?.synced_count ?? 0);
        const message = `OK - key works. ${Number.isFinite(synced) ? synced : 0} verification(s) synced.`;
        setTestState({ tone: "ok", text: message });
        toast(message, "ok");
        return;
      }
      if (!response.ok) {
        const message = errorFrom(data, response);
        setTestState({ tone: "err", text: message });
        toast(message, "bad");
        return;
      }
      const synced = data?.synced ?? data?.count ?? data?.verifications;
      const message =
        data?.detail ||
        data?.message ||
        (synced !== undefined && synced !== null
          ? `OK - key works. ${Number(synced) || 0} verification(s) synced.`
          : "OK - key works.");
      setTestState({ tone: "ok", text: message });
      toast(message, "ok");
    } catch {
      const message = "Could not reach the server.";
      setTestState({ tone: "err", text: message });
      toast(message, "bad");
    } finally {
      setTestingPayproof(false);
    }
  }

  async function testSync() {
    if (testingSync) return;
    setTestingSync(true);
    setSyncState({ tone: "", text: "Testing sync login…" });
    try {
      let response = await fetch("/api/data/integrations/test-sync", { cache: "no-store" });
      let data = await readJson(response);
      if (response.status === 404 || response.status === 405) {
        const [meRes, stationsRes] = await Promise.all([
          fetch("/api/data/me", { cache: "no-store" }),
          fetch("/api/data/stations", { cache: "no-store" }),
        ]);
        const [meData, stationsData] = await Promise.all([readJson(meRes), readJson(stationsRes)]);
        if (!meRes.ok) {
          const message = errorFrom(meData, meRes);
          setSyncState({ tone: "err", text: message });
          toast(message, "bad");
          return;
        }
        if (!stationsRes.ok) {
          const message = errorFrom(stationsData, stationsRes);
          setSyncState({ tone: "err", text: message });
          toast(message, "bad");
          return;
        }
        const stations = stationsFrom(stationsData);
        const online = stations.filter((station) => Boolean(station?.online)).length;
        const message = `Login OK - the sync account works. ${stations.length} station(s), ${online} online.`;
        setSyncState({ tone: "ok", text: message });
        toast(message, "ok");
        return;
      }
      if (!response.ok) {
        const message = errorFrom(data, response);
        setSyncState({ tone: "err", text: message });
        toast(message, "bad");
        return;
      }
      const message = data?.detail || data?.message || "Login OK - the sync account works.";
      setSyncState({ tone: "ok", text: message });
      toast(message, "ok");
    } catch {
      const message = "Could not reach the server.";
      setSyncState({ tone: "err", text: message });
      toast(message, "bad");
    } finally {
      setTestingSync(false);
    }
  }

  async function syncNow() {
    if (syncing) return;
    setSyncing(true);
    setSyncState({ tone: "", text: "Requesting sync…" });
    try {
      const stationsRes = await fetch("/api/data/stations", { cache: "no-store" });
      const stationsData = await readJson(stationsRes);
      if (!stationsRes.ok) {
        const message = errorFrom(stationsData, stationsRes);
        setSyncState({ tone: "err", text: message });
        toast(message, "bad");
        return;
      }
      const first = stationsFrom(stationsData)[0];
      if (!first || !first.station_id) {
        const message = "No studio PC has connected yet.";
        setSyncState({ tone: "warn", text: message });
        toast(message, "warn");
        return;
      }
      const response = await fetch(
        `/api/data/stations/${encodeURIComponent(first.station_id)}/sync-now`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
          cache: "no-store",
        },
      );
      const data = await readJson(response);
      if (!response.ok) {
        const message = errorFrom(data, response);
        setSyncState({ tone: "err", text: message });
        toast(message, "bad");
        return;
      }
      const message = `Sync requested for ${first.name || first.station_id}.`;
      setSyncState({ tone: "ok", text: message });
      toast("Sync requested.", "ok");
    } catch {
      const message = "Could not reach the server.";
      setSyncState({ tone: "err", text: message });
      toast(message, "bad");
    } finally {
      setSyncing(false);
    }
  }

  const fieldsDisabled = loading || saving;
  const ruleCount = (form.bonus_rules || []).length;

  return (
    <div className="ws">
      <Ribbon>
        <RibbonButton
          chrome="check"
          label={saving ? "Saving" : "Save"}
          onClick={save}
          primary
          busy={saving}
          disabled={loading || !initial}
        />
        <RibbonButton
          chrome="close"
          label="Cancel"
          onClick={revert}
          disabled={saving || loading || !initial}
        />
        <RibbonSep />
        <RibbonButton chrome="sync" label="Sync now" onClick={syncNow} disabled={syncing || loading} />
        <RibbonButton
          chrome="link"
          label="Test sync login"
          onClick={testSync}
          disabled={testingSync || loading}
        />
        <RibbonButton
          chrome="check"
          label="Test PayProof connection"
          onClick={testPayproof}
          disabled={testingPayproof || loading}
        />
        <RibbonButton
          chrome="edit"
          label="Business rules…"
          onClick={() => setRulesOpen(true)}
          disabled={loading}
        />
      </Ribbon>

      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Integrations</h1>
            <p className="ws-sub">
              PayProof, Telegram, Buna Bank receipt reader, photo retention, credit/lunch/bonus
              rules and the Studio PC connection.
            </p>
          </div>
        </div>

        {error ? (
          <div className="ws-banner err" role="alert">
            {error}
          </div>
        ) : null}
        {loading && !initial ? <div className="ws-banner info">Loading settings…</div> : null}

        <div className="ws-stack ws-settings-stack">
          <section className="ws-card">
            <h2 className="ws-card-title">Company</h2>
            <div className="formx-grid">
              <div className="formx-field span2">
                <label htmlFor="set-company-name">Company name</label>
                <input
                  id="set-company-name"
                  className="inputx"
                  value={form.company_name ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("company_name", event.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="ws-card">
            <h2 className="ws-card-title">PayProof</h2>
            <div className="formx-grid">
              <SecretInput
                id="set-payproof-key"
                label="PayProof API key"
                value={form.payproof_api_key}
                disabled={fieldsDisabled}
                onChange={(value) => update("payproof_api_key", value)}
              />
              <SecretInput
                id="set-payproof-signing"
                label="PayProof signing secret"
                value={form.payproof_signing_secret}
                disabled={fieldsDisabled}
                onChange={(value) => update("payproof_signing_secret", value)}
              />
              <SecretInput
                id="set-payproof-admin-key"
                label="PayProof admin API key"
                value={form.payproof_admin_api_key}
                hint="Second PayProof account, used for admin cash transfers."
                disabled={fieldsDisabled}
                onChange={(value) => update("payproof_admin_api_key", value)}
              />
              <div className="formx-field">
                <label htmlFor="set-payproof-employee">PayProof employee id</label>
                <input
                  id="set-payproof-employee"
                  className="inputx"
                  type="number"
                  min={0}
                  step={1}
                  value={form.payproof_employee_id ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("payproof_employee_id", event.target.value)}
                />
              </div>
            </div>
            <div className="ws-card-actions">
              <button
                type="button"
                className="btnx"
                onClick={testPayproof}
                disabled={testingPayproof || loading}
              >
                Test PayProof connection
              </button>
              <span className={`ws-status-text ${testState.tone}`} role="status">
                {testState.text}
              </span>
            </div>
          </section>

          <section className="ws-card">
            <h2 className="ws-card-title">Telegram</h2>
            <div className="formx-grid">
              <SecretInput
                id="set-telegram-token"
                label="Telegram bot token"
                value={form.telegram_bot_token}
                disabled={fieldsDisabled}
                onChange={(value) => update("telegram_bot_token", value)}
              />
              <div className="formx-field">
                <label htmlFor="set-telegram-admin">Telegram admin username</label>
                <input
                  id="set-telegram-admin"
                  className="inputx"
                  value={form.telegram_admin_username ?? ""}
                  placeholder="@yosiadmin"
                  disabled={fieldsDisabled}
                  onChange={(event) => update("telegram_admin_username", event.target.value)}
                />
              </div>
              <div className="formx-field span2">
                <label htmlFor="set-telegram-chat">Telegram chat id</label>
                <input
                  id="set-telegram-chat"
                  className="inputx"
                  value={form.telegram_chat_id ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("telegram_chat_id", event.target.value)}
                />
                <span className="formx-hint">Filled automatically when the bot receives /start.</span>
              </div>
            </div>
          </section>

          <section className="ws-card">
            <h2 className="ws-card-title">Buna Bank receipt reader (OpenRouter)</h2>
            <p className="ws-card-sub">
              Used on the server to read uploaded Buna Bank receipts from the employee transfer
              portal.
            </p>
            <div className="formx-grid">
              <SecretInput
                id="set-openrouter-key"
                label="OpenRouter API key"
                value={form.openrouter_api_key}
                disabled={fieldsDisabled}
                onChange={(value) => update("openrouter_api_key", value)}
              />
              <div className="formx-field">
                <label htmlFor="set-openrouter-model">OpenRouter model</label>
                <input
                  id="set-openrouter-model"
                  className="inputx"
                  value={form.openrouter_model ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("openrouter_model", event.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="ws-card">
            <h2 className="ws-card-title">Photos</h2>
            <div className="formx-grid">
              <div className="formx-field">
                <label htmlFor="set-retention">Photo retention on the server (days)</label>
                <input
                  id="set-retention"
                  className="inputx"
                  type="number"
                  min={1}
                  step={1}
                  value={form.photo_retention_days ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("photo_retention_days", event.target.value)}
                />
                <span className="formx-hint">
                  Photos are only deleted on the server; the local copy stays.
                </span>
              </div>
            </div>
            <div className="ws-banner info ws-banner-flush ws-mt">
              The photo upload toggle is a Shop PC setting.
            </div>
          </section>

          <section className="ws-card">
            <h2 className="ws-card-title">Credit, big orders &amp; daily costs</h2>
            <div className="formx-grid">
              <div className="formx-field">
                <label htmlFor="set-credit-min">Minimum received on a normal credit sale (%)</label>
                <input
                  id="set-credit-min"
                  className="inputx"
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.credit_min_percent ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("credit_min_percent", event.target.value)}
                />
              </div>
              <div className="formx-field">
                <label htmlFor="set-big-threshold">Big-order threshold (ETB)</label>
                <input
                  id="set-big-threshold"
                  className="inputx"
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.big_order_threshold ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("big_order_threshold", event.target.value)}
                />
              </div>
              <div className="formx-field">
                <label htmlFor="set-big-min">Minimum received on a big order (%)</label>
                <input
                  id="set-big-min"
                  className="inputx"
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.big_order_min_percent ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("big_order_min_percent", event.target.value)}
                />
              </div>
              <div className="formx-field">
                <label htmlFor="set-lunch-amount">Lunch amount (ETB)</label>
                <input
                  id="set-lunch-amount"
                  className="inputx"
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.lunch_amount ?? ""}
                  disabled={fieldsDisabled}
                  onChange={(event) => update("lunch_amount", event.target.value)}
                />
              </div>
              <div className="formx-field span2">
                <label className="formx-check">
                  <input
                    type="checkbox"
                    checked={Boolean(form.lunch_enabled)}
                    disabled={fieldsDisabled}
                    onChange={(event) => update("lunch_enabled", event.target.checked)}
                  />
                  Lunch enabled
                </label>
              </div>
              <div className="formx-field span2">
                <label className="formx-check">
                  <input
                    type="checkbox"
                    checked={Boolean(form.bonus_enabled)}
                    disabled={fieldsDisabled}
                    onChange={(event) => update("bonus_enabled", event.target.checked)}
                  />
                  Cameraman bonus enabled
                </label>
              </div>
            </div>
            <div className="ws-card-actions">
              <button
                type="button"
                className="btnx"
                onClick={() => setRulesOpen(true)}
                disabled={loading}
              >
                Bonus tiers / business rules…
              </button>
              <span className="ws-status-text">
                {ruleCount} tier(s) · highest matching tier is paid once per sale.
              </span>
            </div>
          </section>

          <section className="ws-card">
            <h2 className="ws-card-title">Studio PC sync</h2>
            <div className="ws-banner info ws-banner-flush">
              The sync server URL and sync account are configured on the Shop PC itself. Use these
              checks to confirm the server side is reachable.
            </div>
            <div className="ws-card-actions">
              <button
                type="button"
                className="btnx"
                onClick={testSync}
                disabled={testingSync || loading}
              >
                Test sync login
              </button>
              <button
                type="button"
                className="btnx"
                onClick={syncNow}
                disabled={syncing || loading}
              >
                Sync now
              </button>
              <span className={`ws-status-text ${syncState.tone}`} role="status">
                {syncState.text}
              </span>
            </div>
          </section>

          <div className="ws-card ws-settings-foot">
            <button
              type="button"
              className="btnx primary"
              onClick={save}
              disabled={saving || loading || !initial}
            >
              {saving ? "Saving…" : "Save settings"}
            </button>
            <button
              type="button"
              className="btnx ghost"
              onClick={revert}
              disabled={saving || loading || !initial}
            >
              Cancel
            </button>
            {status.text ? (
              <span className={`ws-status-text ${status.tone}`} role="status">
                {status.text}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <BusinessRulesDialog
        open={rulesOpen}
        form={form}
        onClose={() => setRulesOpen(false)}
        onSaved={handleRulesSaved}
      />
    </div>
  );
}
