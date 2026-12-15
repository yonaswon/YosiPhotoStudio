"use client";

import { useState } from "react";

import { Ribbon, RibbonButton } from "../Ribbon";
import { toast } from "../../lib/toast";
import "../../app/ws-settings.css";

const UPDATED_SERVER =
  "Password change needs the updated server. Ask the administrator to deploy the backend.";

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

async function verifyCurrentPassword(username, password) {
  let lastStatus = 0;
  for (const url of ["/api/auth/login", "/api/login"]) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
      cache: "no-store",
    });
    if (response.status === 404 || response.status === 405) {
      lastStatus = response.status;
      continue;
    }
    if (response.ok) return { ok: true };
    if (response.status === 400 || response.status === 401) {
      return { ok: false, error: "Current password is incorrect." };
    }
    if (response.status === 403) {
      return { ok: false, error: UPDATED_SERVER };
    }
    const data = await readJson(response);
    return { ok: false, error: errorFrom(data, response) };
  }
  return {
    ok: false,
    error: lastStatus ? UPDATED_SERVER : "Could not verify the current password.",
  };
}

async function changeWithFallback(currentPassword, newPassword) {
  const meResponse = await fetch("/api/data/me", { cache: "no-store" });
  const me = await readJson(meResponse);
  if (!meResponse.ok) {
    if (meResponse.status === 403 || meResponse.status === 404) {
      return { ok: false, error: UPDATED_SERVER };
    }
    return { ok: false, error: errorFrom(me, meResponse) };
  }
  const isStaff = Boolean(me?.is_staff) || me?.role === "admin";
  if (!isStaff || !me?.username) {
    return { ok: false, error: UPDATED_SERVER };
  }

  const verified = await verifyCurrentPassword(me.username, currentPassword);
  if (!verified.ok) return verified;

  const usersResponse = await fetch("/api/data/users", { cache: "no-store" });
  const usersData = await readJson(usersResponse);
  if (!usersResponse.ok) {
    if (usersResponse.status === 403 || usersResponse.status === 404) {
      return { ok: false, error: UPDATED_SERVER };
    }
    return { ok: false, error: errorFrom(usersData, usersResponse) };
  }
  const rows = Array.isArray(usersData?.results) ? usersData.results : [];
  const row = rows.find((item) => item?.username === me.username);
  if (!row || row.id === undefined || row.id === null) {
    return { ok: false, error: UPDATED_SERVER };
  }

  const patchResponse = await fetch(`/api/data/users/${row.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: newPassword }),
    cache: "no-store",
  });
  const patchData = await readJson(patchResponse);
  if (patchResponse.ok) return { ok: true };
  if (patchResponse.status === 403 || patchResponse.status === 404) {
    return { ok: false, error: UPDATED_SERVER };
  }
  return { ok: false, error: errorFrom(patchData, patchResponse) };
}

function validate(current, next, confirm) {
  if (!current || !next || !confirm) return "All password fields are required.";
  if (next.length < 8) return "New password must be at least 8 characters.";
  if (next !== confirm) return "New password and confirmation do not match.";
  if (next === current) return "New password must be different from the current password.";
  return "";
}

export default function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  function clear() {
    if (busy) return;
    setCurrent("");
    setNext("");
    setConfirm("");
    setError("");
    setOk("");
  }

  async function submit(event) {
    event?.preventDefault?.();
    if (busy) return;
    setOk("");
    const problem = validate(current, next, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/data/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: current, new_password: next }),
        cache: "no-store",
      });
      const data = await readJson(response);
      let result;
      if (response.ok) {
        result = { ok: true };
      } else if (response.status === 404 || response.status === 405) {
        result = await changeWithFallback(current, next);
      } else {
        result = { ok: false, error: errorFrom(data, response) };
      }
      if (!result.ok) {
        setError(result.error || "Request failed");
        return;
      }
      setCurrent("");
      setNext("");
      setConfirm("");
      setOk("Password changed.");
      toast("Password changed.", "ok");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ws">
      <Ribbon>
        <RibbonButton chrome="close" label="Clear" onClick={clear} disabled={busy} />
        <RibbonButton
          chrome="check"
          label={busy ? "Saving" : "Save"}
          onClick={submit}
          primary
          busy={busy}
        />
      </Ribbon>
      <div className="ws-body">
        <div className="ws-card ws-cp-card">
          <h1 className="ws-card-title">Change Password</h1>
          <p className="ws-sub ws-cp-sub">
            This changes your web/server login password. The password on the Shop PC is separate.
          </p>

          {error ? (
            <div className="ws-banner err" role="alert">
              {error}
            </div>
          ) : null}
          {ok ? (
            <div className="ws-banner ok" role="status">
              {ok}
            </div>
          ) : null}

          <form className="ws-form-stack" onSubmit={submit} noValidate>
            <div className="formx-field">
              <label htmlFor="cp-current">Current Password</label>
              <input
                id="cp-current"
                className="inputx"
                type="password"
                autoComplete="current-password"
                value={current}
                disabled={busy}
                onChange={(event) => setCurrent(event.target.value)}
              />
            </div>
            <div className="formx-field">
              <label htmlFor="cp-new">New Password</label>
              <input
                id="cp-new"
                className="inputx"
                type="password"
                autoComplete="new-password"
                value={next}
                disabled={busy}
                onChange={(event) => setNext(event.target.value)}
              />
            </div>
            <div className="formx-field">
              <label htmlFor="cp-confirm">Confirm Password</label>
              <input
                id="cp-confirm"
                className="inputx"
                type="password"
                autoComplete="new-password"
                value={confirm}
                disabled={busy}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </div>
            <div className="formx-actions ws-cp-actions">
              <button type="button" className="btnx ghost" onClick={clear} disabled={busy}>
                Clear
              </button>
              <button type="submit" className="btnx primary" disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
