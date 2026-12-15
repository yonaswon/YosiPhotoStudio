"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const text = await response.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }
      if (!response.ok) {
        setError(data.error || `Login failed (HTTP ${response.status}).`);
        return;
      }
      router.push(data.user?.role === "employee" ? "/employee/transfers" : "/");
      router.refresh();
    } catch {
      setError("Cannot reach the shop server. Check the backend and the network, then try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="brand" style={{ padding: 0, marginBottom: 22 }}>
          <div className="brand-mark">YP</div>
          <div>
            <div className="brand-name">Admin Yosi Studio Controller</div>
            <div className="brand-sub">Yosi Photo Studio</div>
          </div>
        </div>
        <h1>Welcome back</h1>
        <p className="subtitle" style={{ marginBottom: 22 }}>
          Sign in with your studio account.
        </p>
        {error ? <div className="error">{error}</div> : null}
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              className="input"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              className="input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          <button className="btn primary" style={{ width: "100%", marginTop: 6 }} disabled={busy}>
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
