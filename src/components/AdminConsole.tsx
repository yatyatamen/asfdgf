"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type GameState = "READY" | "ACTIVE" | "PAUSED" | "STOPPED" | "COMPLETED";
type AdminData = {
  board: {
    game_state: GameState;
    elapsed_seconds: number;
  };
};
type GameAction = "start_game" | "restart_game" | "pause_game" | "resume_game" | "end_game";

function isGameState(value: unknown): value is GameState {
  return ["READY", "ACTIVE", "PAUSED", "STOPPED", "COMPLETED"].includes(String(value));
}

function isAdminData(value: unknown): value is AdminData {
  if (!value || typeof value !== "object" || !("board" in value)) return false;
  const board = value.board;
  if (!board || typeof board !== "object") return false;
  return "game_state" in board
    && isGameState(board.game_state)
    && "elapsed_seconds" in board
    && typeof board.elapsed_seconds === "number";
}

function errorMessage(result: unknown, fallback: string) {
  if (
    result &&
    typeof result === "object" &&
    "error" in result &&
    typeof result.error === "string"
  ) {
    return result.error;
  }
  return fallback;
}

export function AdminConsole() {
  const router = useRouter();
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/admin", { cache: "no-store" });
    const result: unknown = await response.json();
    if (!response.ok) throw new Error(errorMessage(result, "Staff controls could not be loaded."));
    if (!isAdminData(result)) throw new Error("Staff controls returned invalid operation status.");
    setData(result);
  }, []);

  useEffect(() => {
    let active = true;
    const load = () =>
      refresh().catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Staff controls could not be loaded.");
        }
      });

    void load();
    const intervalId = window.setInterval(() => void load(), 5000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [refresh]);

  async function perform(action: GameAction, successMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(result, "Staff action failed."));
      await refresh();
      setNotice(successMessage);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Staff action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      const response = await fetch("/api/restricted-access/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign out failed.");
      router.replace("/login");
    } catch {
      setError("Sign out failed. Please try again.");
    }
  }

  const state = data?.board.game_state;
  const elapsedMinutes = Math.floor((data?.board.elapsed_seconds ?? 0) / 60);
  const canStop = state === "ACTIVE";
  const canEnd = state === "ACTIVE" || state === "PAUSED" || state === "STOPPED";
  const startAction =
    state === "PAUSED" ? "resume_game" : state === "COMPLETED" ? "restart_game" : "start_game";
  const startLabel = state === "COMPLETED" ? "RESET & START" : "START";
  const startConfirmation = state === "PAUSED"
    ? "Resume the operation timer?"
    : state === "COMPLETED"
      ? "Reset the completed operation and start a fresh operation?"
      : "Start the scheduled operation now?";

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <p className="text-sm font-bold tracking-wider text-emerald-800">HTW PROJECT EVERGREEN</p>
          <h1 className="mt-1 text-3xl font-semibold">Staff Controls</h1>
          <p className="mt-1 text-sm text-zinc-600">Events release automatically after the operation starts.</p>
        </div>
        <button className="rounded-lg border border-zinc-300 px-4 py-2 text-sm" onClick={signOut}>
          Sign out
        </button>
      </header>

      {error && <p className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</p>}
      {notice && <p className="mt-5 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900" role="status">{notice}</p>}

      {!data ? (
        <p className="py-8">Loading staff controls…</p>
      ) : (
        <section className="mt-8 rounded-xl border border-zinc-200 p-6">
          <p className="text-sm text-zinc-600">Operation status</p>
          <p className="mt-1 text-2xl font-semibold">{state}</p>
          <p className="mt-1 text-sm text-zinc-600">Elapsed: T+{elapsedMinutes} minutes</p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              className="rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white disabled:opacity-50"
              disabled={busy || (state !== "READY" && state !== "PAUSED" && state !== "COMPLETED")}
              onClick={() => {
                if (window.confirm(startConfirmation)) {
                  void perform(
                    startAction,
                    state === "PAUSED"
                      ? "Operation resumed. Events continue on schedule."
                      : state === "COMPLETED"
                        ? "Operation reset and restarted. Events will release on schedule."
                        : "Operation started. Events will release on schedule.",
                  );
                }
              }}
              type="button"
            >
              {startLabel}
            </button>
            <button
              className="rounded-lg border border-amber-400 px-5 py-3 font-semibold text-amber-900 disabled:opacity-50"
              disabled={busy || !canStop}
              onClick={() => {
                if (window.confirm("Stop the timer? You can resume the operation later.")) {
                  void perform("pause_game", "Operation paused.");
                }
              }}
              type="button"
            >
              STOP
            </button>
            <button
              className="rounded-lg border border-red-300 px-5 py-3 font-semibold text-red-800 disabled:opacity-50"
              disabled={busy || !canEnd}
              onClick={() => {
                if (window.confirm("End the operation and mark it completed? This cannot be undone.")) {
                  void perform("end_game", "Operation ended.");
                }
              }}
              type="button"
            >
              END
            </button>
          </div>
        </section>
      )}

    </main>
  );
}
