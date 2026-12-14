"use client";

import { FormEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";

type Availability = "checking" | "locked" | "open" | "ended" | "unavailable";

export function FinalCodeTerminal({ compact = false }: { compact?: boolean }) {
  const [availability, setAvailability] = useState<Availability>("checking");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [ending, setEnding] = useState<"STAR_SQUAD" | "HTW_INSIDERS" | null>(null);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/final-code", { cache: "no-store" });
        if (active) {
          if (!response.ok) {
            setAvailability("unavailable");
            return;
          }
          const result = (await response.json()) as { open?: boolean; gameEnded?: boolean };
          setAvailability(result.open ? "open" : result.gameEnded ? "ended" : "locked");
        }
      } catch {
        if (active) setAvailability("unavailable");
      }
    }

    void refresh();
    const timerId = window.setInterval(() => void refresh(), 5000);
    return () => {
      active = false;
      window.clearInterval(timerId);
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/final-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const result = (await response.json()) as {
        succeeded?: boolean;
        message?: string;
        error?: string;
        ending?: "STAR_SQUAD" | "HTW_INSIDERS";
        open?: boolean;
        gameEnded?: boolean;
      };
      if (result.succeeded) {
        setAuthorized(true);
        setEnding(result.ending ?? "STAR_SQUAD");
        setSuccessDialogOpen(true);
        return;
      }
      if (result.gameEnded || result.open === false) {
        setAvailability(result.gameEnded ? "ended" : "locked");
      }
      setMessage("No matching authorization. Check the records and try again.");
    } catch {
      setMessage("Submission could not be processed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const successDialog = successDialogOpen && typeof document !== "undefined"
    ? createPortal(
        <div className="authorization-success-backdrop">
          <section
            aria-labelledby="authorization-success-title"
            aria-modal="true"
            className="authorization-success-modal"
            onKeyDown={(event) => {
              if (event.key === "Escape") setSuccessDialogOpen(false);
            }}
            role="dialog"
          >
            <span className="authorization-success-brand">PROJECT EVERGREEN</span>
            <span className="authorization-success-status">
              {ending === "HTW_INSIDERS" ? "EXECUTIVE AUTHORIZATION ACCEPTED" : "AUTHORIZATION ACCEPTED"}
            </span>
            <h1 id="authorization-success-title">
              {ending === "HTW_INSIDERS" ? "H-001 RETAINED" : "H-001 RECOVERY COMPLETE"}
            </h1>
            <h2>
              {ending === "HTW_INSIDERS" ? "HTW / INSIDERS WIN" : "STAR SQUAD SUCCESS"}
            </h2>
            <button
              autoFocus
              className="primary-action authorization-success-close"
              onClick={() => setSuccessDialogOpen(false)}
              type="button"
            >
              關閉
            </button>
          </section>
        </div>,
        document.body,
      )
    : null;

  if (compact) {
    const status =
      availability === "open"
        ? "INPUT OPEN"
        : availability === "ended"
          ? "GAME ENDED"
        : availability === "unavailable"
          ? "UNAVAILABLE"
          : availability === "checking"
            ? "CHECKING"
            : "LOCKED";

    return (
      <section aria-label="Final code entry" className="compact-final-code">
        <div className="compact-final-code-heading">
          <h2>FINAL CODE · H-001</h2>
          <span className={`status-badge ${availability === "open" ? "warning" : "locked"}`}>
            {status}
          </span>
        </div>
        {authorized ? (
          <p className="compact-final-code-response" role="status">
            {ending === "HTW_INSIDERS" ? "HTW / INSIDERS WIN" : "STAR SQUAD SUCCESS"}
          </p>
        ) : availability === "open" ? (
          <form className="compact-final-code-form" onSubmit={submit}>
            <label className="sr-only" htmlFor="final-code-compact">Final authorization code</label>
            <input
              autoComplete="off"
              disabled={loading}
              id="final-code-compact"
              maxLength={200}
              onChange={(event) => setCode(event.target.value)}
              placeholder="ENTER FINAL CODE"
              required
              value={code}
            />
            <button className="primary-action" disabled={loading} type="submit">
              {loading ? "VERIFYING…" : "SUBMIT"}
            </button>
          </form>
        ) : (
          <p className="compact-final-code-response" role="status">
            {availability === "ended" ? "GAME ENDED" : availability === "unavailable" ? "SERVICE UNAVAILABLE" : "ENTRY LOCKED"}
          </p>
        )}
        {message && <p className="compact-final-code-message" role="status">{message}</p>}
        {successDialog}
      </section>
    );
  }

  return (
    <>
      <div className="page-shell">
        <header className="page-heading">
          <div>
            <span className="section-label">FINAL AUTHORIZATION</span>
            <h2>H-001 FINAL AUTHORIZATION</h2>
            <p>Enter your team&apos;s final authorization code.</p>
          </div>
          <span className={`status-badge ${availability === "open" ? "warning" : "locked"}`}>
            {availability === "open" ? "INPUT ENABLED" : availability === "ended" ? "GAME ENDED" : availability === "unavailable" ? "SYSTEM UNAVAILABLE" : "LOCKED"}
          </span>
        </header>

        <section className="authorization-terminal panel">
          <div className="terminal-heading">
            <span className="terminal-mark">HTW / SECURE</span>
            <span className="mono">AUTH · H-001</span>
          </div>
          {authorized ? (
            <div className="terminal-state">
              <span className="eyebrow">
                {ending === "HTW_INSIDERS" ? "EXECUTIVE AUTHORIZATION ACCEPTED" : "AUTHORIZATION ACCEPTED"}
              </span>
              <h2>
                {ending === "HTW_INSIDERS" ? "HTW / INSIDERS WIN" : "STAR SQUAD SUCCESS"}
              </h2>
              <p>
                {ending === "HTW_INSIDERS"
                  ? "The executive custody order has been accepted before the independent recovery authorization. HTW keeps control of the surviving H-001 index."
                  : "The original H-001 index has been authenticated. The independent recovery protocol is now authorized. HTW Executive Control has lost the ability to quietly replace the surviving record."}
              </p>
            </div>
          ) : availability === "open" ? (
            <>
              <div className="terminal-prompt">
                <span className="terminal-dot" />
                <div>
                  <span className="eyebrow">AUTHORIZATION CHANNEL</span>
                  <h2>Enter your team&apos;s final authorization code</h2>
                </div>
              </div>
              <form className="authorization-form" onSubmit={submit}>
                <label className="sr-only" htmlFor="final-code">Final authorization code</label>
                <input
                  autoComplete="off"
                  disabled={loading}
                  id="final-code"
                  maxLength={200}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="ENTER AUTHORIZATION"
                  required
                  value={code}
                />
                <button className="primary-action" disabled={loading} type="submit">
                  {loading ? "VERIFYING…" : "SUBMIT AUTHORIZATION"}
                </button>
              </form>
            </>
          ) : (
            <div className={availability === "unavailable" ? "terminal-state error-state" : "terminal-state"}>
              <span className="eyebrow">SYSTEM RESPONSE</span>
              <h2>
                {availability === "checking"
                  ? "Checking authorization window"
                  : availability === "ended"
                    ? "The game has ended"
                  : availability === "unavailable"
                    ? "Availability cannot be confirmed"
                    : "Authorization channel locked"}
              </h2>
              <p>
                {availability === "locked"
                  ? "The final-code service will determine availability from the official game timer. No code input is available while locked."
                  : availability === "ended"
                    ? "The game has ended. Final authorization is closed."
                  : availability === "unavailable"
                    ? "The service could not verify the release state. Input remains unavailable; retry after connectivity is restored."
                    : "Verifying the official release state…"}
              </p>
            </div>
          )}

          {message && (
            <p className="terminal-response" role="status">
              {message}
            </p>
          )}
          <div className="terminal-footer">
            <span>NO PLAYER BALLOT OR ENDING DECISION IS RECORDED HERE</span>
            <span>H-001 AUTHORIZATION ONLY</span>
          </div>
        </section>

        <p className="panel-copy final-code-note">
          This terminal accepts the configured final authorization only and records the result for Guardian review. Paper-only checks remain Guardian-managed.
        </p>
      </div>
      {successDialog}
    </>
  );
}
