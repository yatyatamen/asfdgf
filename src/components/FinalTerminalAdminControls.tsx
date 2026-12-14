"use client";

import { useCallback, useEffect, useState } from "react";

type TerminalData = {
  terminal: {
    gameStatus: string;
    gameState: string;
    elapsedSeconds: number;
    p12Status: string;
    acceptedAt: string | null;
    actionSource: string | null;
    x1HoldUsed: boolean;
    x1HoldAvailable: boolean;
    holdExpiresAt: string | null;
    x2Choice: string;
    x2FinalLockActive: boolean;
    x2FinalLockAvailable: boolean;
    lockUntil: string | null;
    sabotageChain: string;
  };
  attempts: Array<{ succeeded: boolean; action_source: string; created_at: string }>;
  logs: Array<{
    action: string;
    result: string;
    action_source: string;
    occurred_at: string;
    details: Record<string, unknown>;
  }>;
};

function remainingSeconds(until: string | null, now: number) {
  return until ? Math.max(0, Math.ceil((Date.parse(until) - now) / 1000)) : 0;
}

export function FinalTerminalAdminControls() {
  const [data, setData] = useState<TerminalData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/admin/final-terminal", { cache: "no-store" });
    const result = (await response.json()) as TerminalData & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "P12 controls could not be loaded.");
    setData(result);
    setNow(Date.now());
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        await refresh();
        if (active) setError("");
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "P12 controls unavailable.");
      }
    };
    void load();
    const refreshId = window.setInterval(() => void load(), 2000);
    const clockId = window.setInterval(() => setNow(Date.now()), 250);
    return () => {
      active = false;
      window.clearInterval(refreshId);
      window.clearInterval(clockId);
    };
  }, [refresh]);

  async function perform(action: string, success: string, choice?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/final-terminal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, choice }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Final terminal action failed.");
      setNotice(success);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Final terminal action failed.");
    } finally {
      setBusy(false);
    }
  }

  const terminal = data?.terminal;
  const holdSeconds = remainingSeconds(terminal?.holdExpiresAt ?? null, now);
  const canRecordChoice = Boolean(
    terminal?.gameState === "ACTIVE" &&
    terminal.elapsedSeconds >= 3420 &&
    terminal.elapsedSeconds < 4500 &&
    terminal.x1HoldAvailable &&
    terminal.sabotageChain === "ENABLED",
  );
  const canHold = Boolean(
    terminal?.gameState === "ACTIVE" &&
    terminal.elapsedSeconds >= 3420 &&
    terminal.elapsedSeconds < 4200 &&
    terminal.p12Status === "OPEN" &&
    !terminal.x1HoldUsed &&
    terminal.x1HoldAvailable &&
    terminal.sabotageChain === "ENABLED",
  );
  const canLock = Boolean(
    terminal?.gameState === "ACTIVE" &&
    terminal.elapsedSeconds >= 4200 &&
    terminal.elapsedSeconds < 4500 &&
    (terminal.p12Status === "OPEN" || terminal.p12Status === "HOLD") &&
    terminal.x1HoldUsed &&
    terminal.x2Choice === "LOYAL" &&
    terminal.x2FinalLockAvailable &&
    terminal.sabotageChain === "ENABLED",
  );
  const canOverride = Boolean(
    terminal?.gameState === "ACTIVE" &&
    terminal.sabotageChain === "ENABLED" &&
    terminal.gameStatus !== "ENDED_SUCCESS",
  );
  const canRecordPaperSuccess = Boolean(
    terminal?.gameState === "ACTIVE" &&
    terminal.elapsedSeconds >= 3420 &&
    terminal.elapsedSeconds < 4500 &&
    terminal.p12Status === "OPEN",
  );

  return (
    <section className="mt-6 rounded-xl border border-emerald-300 bg-emerald-50/40 p-6">
      <header>
        <p className="text-sm font-bold tracking-wider text-emerald-800">G2 · FINAL TERMINAL</p>
        <h2 className="mt-1 text-xl font-semibold">P12 and X1/X2 controls</h2>
        <p className="mt-1 text-sm text-zinc-700">
          Use only after receiving the matching sealed physical card. All controls are server-validated and logged.
        </p>
      </header>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {notice && <p className="mt-4 rounded-lg bg-emerald-100 p-3 text-sm text-emerald-900" role="status">{notice}</p>}

      {!terminal ? (
        <p className="mt-4 text-sm text-zinc-600">Loading final terminal state…</p>
      ) : (
        <>
          <div className="mt-4 grid gap-2 rounded-lg bg-white p-4 text-sm sm:grid-cols-2">
            <p><strong>Game:</strong> {terminal.gameStatus} · T+{Math.floor(terminal.elapsedSeconds / 60)}:{String(terminal.elapsedSeconds % 60).padStart(2, "0")}</p>
            <p><strong>P12:</strong> {terminal.p12Status}</p>
            <p><strong>X1 HOLD used:</strong> {terminal.x1HoldUsed ? "YES" : "NO"}</p>
            <p><strong>X2 physical choice:</strong> {terminal.x2Choice}</p>
            <p><strong>X2 final lock:</strong> {terminal.x2FinalLockActive ? "ACTIVE" : "INACTIVE"}</p>
            <p><strong>X chain:</strong> {terminal.sabotageChain}</p>
            {terminal.p12Status === "HOLD" && (
              <p className="font-semibold sm:col-span-2" role="timer">
                AUTHORIZATION TEMPORARILY HELD · {holdSeconds}s
              </p>
            )}
            {terminal.p12Status === "FINAL_LOCK" && (
              <p className="font-semibold sm:col-span-2">EXECUTIVE AUTHORIZATION LOCKED</p>
            )}
            {terminal.acceptedAt && (
              <p className="sm:col-span-2">
                P12 success · {new Date(terminal.acceptedAt).toLocaleString()} · {terminal.actionSource}
              </p>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-white p-4">
              <h3 className="font-semibold">Record X2 physical choice</h3>
              <p className="mt-1 text-sm text-zinc-600">Record the choice communicated by X2; do not infer it from other actions.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="rounded border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={busy || !canRecordChoice} onClick={() => void perform("record_x2_choice", "X2 LOYAL choice recorded.", "LOYAL")} type="button">RECORD LOYAL</button>
                <button className="rounded border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={busy || !canRecordChoice} onClick={() => void perform("record_x2_choice", "X2 non-loyal choice recorded.", "OTHER")} type="button">RECORD OTHER</button>
              </div>
            </div>
            <div className="rounded-lg bg-white p-4">
              <h3 className="font-semibold">X1 · 120-second hold</h3>
              <p className="mt-1 text-sm text-zinc-600">Activate after receiving X1&apos;s SYSTEM HOLD card, during T+57:00–T+69:59.</p>
              <button className="mt-3 rounded bg-amber-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy || !canHold} onClick={() => void perform("activate_x1_hold", "X1 hold activated for exactly 120 seconds.")} type="button">ACTIVATE X1 HOLD</button>
            </div>
            <div className="rounded-lg bg-white p-4">
              <h3 className="font-semibold">X2 · final lock</h3>
              <p className="mt-1 text-sm text-zinc-600">Requires the recorded LOYAL choice and a used X1 hold; active only during T+70:00–T+74:59.</p>
              <button className="mt-3 rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy || !canLock} onClick={() => void perform("activate_x2_final_lock", "X2 final lock activated until T+75.")} type="button">ACTIVATE X2 FINAL LOCK</button>
            </div>
            <div className="rounded-lg bg-white p-4">
              <h3 className="font-semibold">X2 · override key</h3>
              <p className="mt-1 text-sm text-zinc-600">Apply the physical key received through G3. Success cannot be reversed.</p>
              <button className="mt-3 rounded border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={busy || !canOverride} onClick={() => {
                if (window.confirm("Apply the physical X2 OVERRIDE KEY and disable the sabotage chain?")) {
                  void perform("x2_override", "X2 override applied; the chain is disabled.");
                }
              }} type="button">APPLY X2 OVERRIDE KEY</button>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-zinc-200 bg-white p-4">
            <h3 className="font-semibold">Offline paper fallback</h3>
            <p className="mt-1 text-sm text-zinc-600">After physically checking the sealed P12 paper entry, record its acceptance here. Active HOLD and FINAL LOCK are enforced by the same server state.</p>
            <button className="mt-3 rounded border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={busy || !canRecordPaperSuccess} onClick={() => {
              if (window.confirm("Confirm that the sealed paper P12 value was physically checked and matches?")) {
                void perform("record_paper_p12", "Paper P12 accepted; the game ended immediately.");
              }
            }} type="button">RECORD VERIFIED PAPER P12</button>
          </div>

          <div className="mt-4 rounded-lg bg-white p-4">
            <h3 className="font-semibold">P12 attempts · newest first</h3>
            {data.attempts.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-600">No attempts recorded.</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {data.attempts.map((attempt, index) => (
                  <li className="border-t border-zinc-100 pt-2" key={`${attempt.created_at}-${index}`}>
                    {attempt.succeeded ? "SUCCESS" : "REJECTED"} · {attempt.action_source} · {new Date(attempt.created_at).toLocaleString()}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 rounded-lg bg-white p-4">
            <h3 className="font-semibold">P12 and sabotage activity · newest first</h3>
            {data.logs.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-600">No terminal actions recorded.</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {data.logs.map((log, index) => (
                  <li className="border-t border-zinc-100 pt-2" key={`${log.occurred_at}-${index}`}>
                    <strong>{log.action}</strong> · {log.result} · {log.action_source} · {new Date(log.occurred_at).toLocaleString()}
                    {Object.keys(log.details).length > 0 && (
                      <pre className="mt-1 whitespace-pre-wrap break-words text-xs text-zinc-600">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
