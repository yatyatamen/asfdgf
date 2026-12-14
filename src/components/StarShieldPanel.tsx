"use client";

import { FormEvent, useEffect, useState } from "react";

export function StarShieldPanel({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [activated, setActivated] = useState(false);
  const [gameEnded, setGameEnded] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function refresh() {
    try {
      const response = await fetch("/api/star-shield", { cache: "no-store" });
      if (!response.ok) return;
      const result = (await response.json()) as {
        open?: boolean;
        activated?: boolean;
        gameEnded?: boolean;
      };
      setOpen(Boolean(result.open));
      setActivated(Boolean(result.activated));
      setGameEnded(Boolean(result.gameEnded));
    } catch {
      setOpen(false);
    }
  }

  useEffect(() => {
    const initialId = window.setTimeout(() => void refresh(), 0);
    const timerId = window.setInterval(() => void refresh(), 5000);
    return () => {
      window.clearTimeout(initialId);
      window.clearInterval(timerId);
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/star-shield", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const result = (await response.json()) as { accepted?: boolean; message?: string };
      if (result.accepted) {
        setActivated(true);
        setOpen(false);
      }
      setMessage(result.message ?? "No matching authorization.");
    } catch {
      setMessage("Submission could not be processed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (compact) {
    return (
      <section aria-label="STAR SHIELD" className="compact-final-code">
        <div className="compact-final-code-heading">
          <h2>STAR SHIELD</h2>
          <span className={`status-badge ${open ? "warning" : "locked"}`}>
            {activated ? "ACTIVATED" : gameEnded ? "GAME ENDED" : open ? "INPUT OPEN" : "LOCKED"}
          </span>
        </div>
        {open ? (
          <form className="compact-final-code-form" onSubmit={submit}>
            <label className="sr-only" htmlFor="star-shield-code">STAR SHIELD recovery authorization</label>
            <input
              autoComplete="off"
              disabled={loading}
              id="star-shield-code"
              maxLength={200}
              onChange={(event) => setCode(event.target.value)}
              placeholder="ENTER RECOVERY STRING"
              required
              value={code}
            />
            <button className="primary-action" disabled={loading} type="submit">
              {loading ? "VERIFYING…" : "ACTIVATE"}
            </button>
          </form>
        ) : (
          <p className="compact-final-code-response" role="status">
            {activated
              ? "STAR SHIELD ACTIVATED — Executive interference has been neutralized. The investigation remains active."
              : "GRINCH Recovery Protocol — enter the recovery authorization string."}
          </p>
        )}
        {message && <p className="compact-final-code-message" role="status">{message}</p>}
      </section>
    );
  }

  return (
    <section className="authorization-terminal panel">
      <h2>STAR SHIELD</h2>
      {open ? (
        <form className="authorization-form" onSubmit={submit}>
          <label htmlFor="star-shield-full">GRINCH Recovery Protocol — enter the recovery authorization string.</label>
          <input
            autoComplete="off"
            disabled={loading}
            id="star-shield-full"
            maxLength={200}
            onChange={(event) => setCode(event.target.value)}
            required
            value={code}
          />
          <button className="primary-action" disabled={loading} type="submit">
            {loading ? "VERIFYING…" : "ACTIVATE"}
          </button>
        </form>
      ) : (
        <p role="status">
          {activated
            ? "STAR SHIELD ACTIVATED — Executive interference has been neutralized. The investigation remains active."
            : "STAR SHIELD is locked."}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
