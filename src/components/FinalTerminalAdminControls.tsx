"use client";

import { useCallback, useEffect, useState } from "react";

type TerminalData = {
  terminal: {
    gameStatus: string;
    gameState: string;
    elapsedSeconds: number;
    endedBy: string | null;
    acceptedCodeType: "P12" | "X12" | null;
    endedAt: string | null;
    x2Choice: "PENDING" | "STAY" | "DEFECT" | "NEUTRAL";
    mirrorRestoreActive: boolean;
    mirrorRestoreAuthorized: boolean;
    systemHoldEnabled: boolean;
    systemHoldUsed: boolean;
    p12HoldUntil: string | null;
  };
  attempts: Array<{ succeeded: boolean; action_source: string | null; created_at: string }>;
  logs: Array<{ action: string; result: string; action_source: string | null; occurred_at: string }>;
};

export function FinalTerminalAdminControls() {
  const [data, setData] = useState<TerminalData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/admin/final-terminal", { cache: "no-store" });
    const result = (await response.json()) as TerminalData & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Final terminal controls could not be loaded.");
    setData(result);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        await refresh();
        if (active) setError("");
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Final terminal controls unavailable.");
      }
    };
    void load();
    const refreshId = window.setInterval(() => void load(), 2000);
    return () => {
      active = false;
      window.clearInterval(refreshId);
    };
  }, [refresh]);

  async function perform(action: string, choice?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/final-terminal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, choice }),
      });
      const result = (await response.json()) as { error?: string; ok?: boolean };
      if (!response.ok) throw new Error(result.error ?? "Final terminal action failed.");
      setNotice(action === "record_x2_choice" ? "X2 choice recorded." : "Physical final authorization recorded.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Final terminal action failed.");
    } finally {
      setBusy(false);
    }
  }

  const terminal = data?.terminal;
  const choiceAvailable =
    terminal?.gameState === "ACTIVE" &&
    terminal.gameStatus === "ACTIVE" &&
    terminal.elapsedSeconds >= 3120 &&
    terminal.elapsedSeconds < 4500 &&
    terminal.x2Choice === "PENDING" &&
    terminal.endedBy === null;
  const paperAvailable =
    terminal?.gameState === "ACTIVE" &&
    terminal.gameStatus === "ACTIVE" &&
    terminal.elapsedSeconds >= 3420 &&
    terminal.elapsedSeconds < 4500 &&
    terminal.endedBy === null;

  return (
    <section className="mt-6 rounded-xl border border-emerald-300 bg-emerald-50/40 p-6">
      <header>
        <p className="text-sm font-bold tracking-wider text-emerald-800">GUARDIAN · FINAL AUTHORIZATION</p>
        <h2 className="mt-1 text-xl font-semibold">P12 / X12 terminal</h2>
      </header>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {notice && <p className="mt-4 rounded-lg bg-emerald-100 p-3 text-sm text-emerald-900" role="status">{notice}</p>}

      {!terminal ? (
        <p className="mt-4 text-sm text-zinc-600">Loading final terminal state…</p>
      ) : (
        <>
          <div className="mt-4 grid gap-2 rounded-lg bg-white p-4 text-sm sm:grid-cols-2">
            <p><strong>Game:</strong> {terminal.gameStatus} · T+{Math.floor(terminal.elapsedSeconds / 60)}:{String(terminal.elapsedSeconds % 60).padStart(2, "0")}</p>
            <p><strong>X2 choice:</strong> {terminal.x2Choice}</p>
            <p><strong>MIRROR RESTORE:</strong> {terminal.mirrorRestoreActive ? "ACTIVE" : "INACTIVE"}</p>
            <p><strong>Silver release:</strong> {terminal.mirrorRestoreAuthorized ? "AUTHORIZED" : "LOCKED"}</p>
            <p><strong>SYSTEM HOLD:</strong> {terminal.systemHoldUsed ? "USED" : terminal.systemHoldEnabled ? "AVAILABLE" : "DISABLED"}</p>
            {terminal.p12HoldUntil && (
              <p><strong>P12 held until:</strong> {new Date(terminal.p12HoldUntil).toLocaleString()}</p>
            )}
            {terminal.endedBy && (
              <p className="sm:col-span-2"><strong>Ended by:</strong> {terminal.endedBy}</p>
            )}
            {terminal.endedAt && (
              <p className="sm:col-span-2"><strong>Ended at:</strong> {new Date(terminal.endedAt).toLocaleString()}</p>
            )}
          </div>

          <div className="mt-4 rounded-lg bg-white p-4">
            <h3 className="font-semibold">G2 / G3 private X2 choice</h3>
            <p className="mt-1 text-sm text-zinc-600">Set exactly once after the physical choice is received.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["STAY", "DEFECT", "NEUTRAL"] as const).map((choice) => (
                <button
                  className="rounded border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
                  disabled={busy || !choiceAvailable}
                  key={choice}
                  onClick={() => void perform("record_x2_choice", choice)}
                  type="button"
                >
                  {choice}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-lg bg-white p-4">
            <h3 className="font-semibold">G3 · MIRROR RESTORE authorization</h3>
            <p className="mt-1 text-sm text-zinc-600">
              Authorize only after checksum 2413 and source trail C12/C26, C09 and C49 are verified.
            </p>
            <button
              className="mt-3 rounded border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
              disabled={busy || terminal.mirrorRestoreAuthorized || terminal.elapsedSeconds < 2400 || terminal.elapsedSeconds >= 4500}
              onClick={() => void perform("authorize_mirror_restore")}
              type="button"
            >
              AUTHORIZE SILVER SLIPS
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-white p-4">
              <h3 className="font-semibold">Offline P12 receipt</h3>
              <button
                className="mt-3 rounded border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
                disabled={busy || !paperAvailable}
                onClick={() => {
                  if (window.confirm("Confirm the sealed P12 value was received and verified before T+75:00?")) {
                    void perform("record_paper_p12");
                  }
                }}
                type="button"
              >
                RECORD VERIFIED P12
              </button>
            </div>
            <div className="rounded-lg bg-white p-4">
              <h3 className="font-semibold">Offline X12 receipt</h3>
              <button
                className="mt-3 rounded border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
                disabled={busy || !paperAvailable || terminal.x2Choice !== "STAY"}
                onClick={() => {
                  if (window.confirm("Confirm the sealed X12 value was received and X2 is recorded STAY?")) {
                    void perform("record_paper_x12");
                  }
                }}
                type="button"
              >
                RECORD VERIFIED X12
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-lg bg-white p-4">
            <h3 className="font-semibold">Recent submissions</h3>
            {data?.attempts.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-600">No submissions recorded.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {data?.attempts.map((attempt) => (
                  <li key={`${attempt.created_at}-${attempt.succeeded}`}>
                    {attempt.succeeded ? "Accepted" : "Rejected"} · {attempt.action_source ?? "unknown"} · {new Date(attempt.created_at).toLocaleTimeString()}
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
