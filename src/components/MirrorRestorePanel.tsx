"use client";

import { FormEvent, useEffect, useState } from "react";

type ShieldState = "checking" | "locked" | "open" | "active" | "ended" | "unavailable";

export function MirrorRestorePanel({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<ShieldState>("checking");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/mirror-restore", { cache: "no-store" });
        if (response.status === 401 || response.status === 403) {
          if (active) setState("locked");
          return;
        }
        if (!response.ok) throw new Error("Archive restoration status is unavailable.");
        const result = (await response.json()) as {
          open?: boolean;
          accepted?: boolean;
          gameEnded?: boolean;
        };
        if (active) {
          setState(
            result.accepted
              ? "active"
              : result.gameEnded
                ? "ended"
                : result.open
                  ? "open"
                  : "locked",
          );
        }
      } catch {
        if (active) setState("unavailable");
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
      const response = await fetch("/api/mirror-restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const result = (await response.json()) as {
        accepted?: boolean;
        message?: string;
      };
      setMessage(result.message ?? "The archive restoration could not be processed.");
      if (result.accepted) {
        setState("active");
        setCode("");
      }
    } catch {
      setMessage("The archive restoration could not be processed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const label = {
    checking: "CHECKING",
    locked: "LOCKED",
    open: "INPUT OPEN",
    active: "ACTIVE",
    ended: "GAME ENDED",
    unavailable: "UNAVAILABLE",
  }[state];

  return (
    <section
      aria-label="MIRROR RESTORE archive restoration"
      className={compact ? "compact-final-code" : "panel"}
    >
      <div className="compact-final-code-heading">
        <h2>MIRROR RESTORE</h2>
        <span className={`status-badge ${state === "open" ? "warning" : "locked"}`}>
          {label}
        </span>
      </div>
      <p className="panel-copy">
        Restore the original archive record through this neutral preservation control.
      </p>
      {state === "open" ? (
        <form className="compact-final-code-form" onSubmit={submit}>
          <label className="sr-only" htmlFor={compact ? "mirror-restore-compact" : "mirror-restore"}>
            MIRROR RESTORE archive restoration
          </label>
          <input
            autoComplete="off"
            disabled={loading}
            id={compact ? "mirror-restore-compact" : "mirror-restore"}
            maxLength={200}
            onChange={(event) => setCode(event.target.value)}
            placeholder="ARCHIVE RESTORE CODE"
            required
            value={code}
          />
          <button className="primary-action" disabled={loading} type="submit">
            {loading ? "VERIFYING…" : "SUBMIT RESTORE CODE"}
          </button>
        </form>
      ) : (
        <p className="compact-final-code-response" role="status">
          {state === "active"
            ? "Original archive restoration accepted."
            : state === "ended"
              ? "GAME ENDED"
              : state === "unavailable"
                ? "SERVICE UNAVAILABLE"
                : state === "locked"
                  ? "Only eligible authenticated players may use this terminal from T+48."
                  : "Checking the official game timer…"}
        </p>
      )}
      {message && <p className="compact-final-code-message" role="status">{message}</p>}
    </section>
  );
}
