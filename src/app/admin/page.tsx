"use client";

import { useEffect, useState } from "react";

type AdminData = {
  departments: Array<{ id: string; route_state: string }>;
  state: {
    first_briefing_enabled: boolean;
    final_exchange_enabled: boolean;
    recovery_enabled: boolean;
    star_shield_complete: boolean;
  } | null;
  audit: Array<{
    id: string;
    action: string;
    department: string | null;
    outcome: string;
    reason: string | null;
    created_at: string;
  }>;
};

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/v7/admin", { cache: "no-store" });
    if (!response.ok) throw new Error((await response.json()).error ?? "Guardian access required.");
    setData(await response.json());
  }

  useEffect(() => {
    fetch("/api/v7/admin", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json()).error ?? "Guardian access required.");
        setData(await response.json());
      })
      .catch((reason) => setError(reason.message));
  }, []);

  async function action(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/v7/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) setError((await response.json()).error ?? "Action failed.");
    await load().catch(() => undefined);
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="text-3xl font-semibold">Guardian Admin</h1>
      {error && <p className="mt-4 rounded border border-red-300 p-3 text-red-700">{error}</p>}
      {data && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded border border-zinc-300 p-5">
            <h2 className="font-semibold">Departments and reports</h2>
            {data.departments.map((department) => (
              <div key={department.id} className="mt-4 border-t border-zinc-200 pt-3">
                <strong>{department.id}</strong> · {department.route_state}
                <div className="mt-2 flex flex-wrap gap-2">
                  {["SUBMITTED", "RETURNED", "VERIFIED"].map((status) => (
                    <button disabled={busy} className="rounded border px-2 py-1 text-xs" key={status} onClick={() => action({ action: "set_report_status", department: department.id, status })} type="button">{status}</button>
                  ))}
                  <button disabled={busy} className="rounded border px-2 py-1 text-xs" onClick={() => action({ action: "release_ciphertext", department: department.id })} type="button">Record fragment released</button>
                </div>
              </div>
            ))}
          </section>
          <section className="rounded border border-zinc-300 p-5">
            <h2 className="font-semibold">Clue releases</h2>
            {["RD", "CY", "SEC", "INF"].map((department) => (
              <button disabled={busy} className="mr-2 mt-3 rounded border px-3 py-2 text-xs" key={department} onClick={() => {
                const clueId = window.prompt(`Next clue ID for ${department}`);
                if (clueId) action({ action: "release_clue", department, clueId });
              }} type="button">Release {department} clue</button>
            ))}
          </section>
          <section className="rounded border border-zinc-300 p-5">
            <h2 className="font-semibold">Session controls</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button disabled={busy} className="rounded border px-3 py-2 text-xs" onClick={() => action({ action: "set_window", window: "FIRST", enabled: !data.state?.first_briefing_enabled })} type="button">Toggle first briefing</button>
              <button disabled={busy} className="rounded border px-3 py-2 text-xs" onClick={() => action({ action: "set_window", window: "FINAL", enabled: !data.state?.final_exchange_enabled })} type="button">Toggle final exchange</button>
              <button disabled={busy} className="rounded border px-3 py-2 text-xs" onClick={() => action({ action: "set_recovery", enabled: !data.state?.recovery_enabled })} type="button">Toggle recovery</button>
              <button disabled={busy} className="rounded border px-3 py-2 text-xs" onClick={() => action({ action: "set_star_shield", complete: !data.state?.star_shield_complete })} type="button">Toggle Star Shield</button>
            </div>
          </section>
          <section className="rounded border border-zinc-300 p-5">
            <h2 className="font-semibold">X2 / Offline</h2>
            <div className="mt-3 flex gap-2">
              <button disabled={busy} className="rounded border px-3 py-2 text-xs" onClick={() => action({ action: "set_x2_choice", choice: "PROTECT" })} type="button">PROTECT</button>
              <button disabled={busy} className="rounded border px-3 py-2 text-xs" onClick={() => action({ action: "set_x2_choice", choice: "DISCLOSE" })} type="button">DISCLOSE</button>
              <button disabled={busy} className="rounded border px-3 py-2 text-xs" onClick={() => {
                const reason = window.prompt("Offline override reason");
                if (reason) action({ action: "offline_override", reason });
              }} type="button">Offline override</button>
            </div>
          </section>
          <section className="rounded border border-zinc-300 p-5 lg:col-span-2">
            <h2 className="font-semibold">Audit log</h2>
            <div className="mt-3 max-h-96 overflow-auto">
              {data.audit.map((entry) => (
                <div key={entry.id} className="border-b border-zinc-200 py-2 text-xs">
                  <strong>{entry.action}</strong> · {entry.department ?? "-"} · {entry.outcome} · {entry.created_at} · {entry.reason ?? ""}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
