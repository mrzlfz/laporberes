"use client";

import { useState } from "react";

export default function SetupKeyPage() {
  const [token, setToken] = useState("");
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/setup-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, key }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      setMessage(
        response.ok
          ? "Key saved on the server. You can close this page."
          : data.error || "Setup failed.",
      );
      if (response.ok) setKey("");
    } catch {
      setMessage("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" style={{ maxWidth: 560, margin: "40px auto" }}>
      <h1>Owner setup</h1>
      <p className="hint">
        One-time step: paste the setup token you were given and your Gemini
        API key. The key is stored only on this server and is never shown
        again.
      </p>
      <form onSubmit={submit}>
        <label htmlFor="token">Setup token</label>
        <input
          id="token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
          required
        />
        <label htmlFor="key">Gemini API key</label>
        <input
          id="key"
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoComplete="off"
          required
        />
        <div className="actions">
          <button className="primary" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save key on server"}
          </button>
        </div>
        {message && <p className="hint">{message}</p>}
      </form>
    </section>
  );
}
