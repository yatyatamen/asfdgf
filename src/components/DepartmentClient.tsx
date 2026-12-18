"use client";

import { useEffect, useState } from "react";

export function DepartmentClient({ departmentId }: { departmentId: string }) {
  const [data, setData] = useState<{ route: { name_en: string; name_zh: string; route_state: string }; clues: Array<{ id: string; released: boolean }>; nextClueId: string | null; teamNote: string } | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/v7/department/${departmentId}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json()).error ?? "Unable to load department.");
        const result = await response.json();
        setData(result);
        setNote(result.teamNote ?? "");
      })
      .catch((reason) => setError(reason.message));
  }, [departmentId]);

  async function saveNote() {
    const response = await fetch(`/api/v7/department/${departmentId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    });
    if (!response.ok) setError((await response.json()).error ?? "Unable to save.");
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      {error && <p className="mb-4 rounded border border-red-300 p-3 text-red-700">{error}</p>}
      {data && (
        <>
          <h1 className="text-3xl font-semibold">{data.route.name_en} / {data.route.name_zh}</h1>
          <p className="mt-2 text-sm font-semibold">{data.route.route_state}</p>
          <p className="mt-6">Next physical clue: <strong>{data.nextClueId ?? "All four clues released"}</strong></p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {data.clues.map((clue) => (
              <div key={clue.id} className="rounded border border-zinc-300 p-4">
                <strong>{clue.id}</strong>
                <span className="ml-3 text-xs">{clue.released ? "RELEASED" : "NOT RELEASED"}</span>
              </div>
            ))}
          </div>
          <label className="mt-8 block">
            <span className="font-semibold">Private team findings</span>
            <textarea className="mt-2 min-h-32 w-full rounded border border-zinc-300 p-3" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <button className="mt-3 rounded bg-zinc-900 px-4 py-2 text-white" onClick={saveNote} type="button">Save private note</button>
        </>
      )}
    </div>
  );
}
