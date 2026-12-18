"use client";

import { useEffect, useState } from "react";

export default function ArchivePage() {
  const [clues, setClues] = useState<Array<{ id: string; titleEn: string; titleZh: string; bodyEn: string | null; bodyZh: string | null; releasedAt: string }>>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/v7/archive", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error((await response.json()).error ?? "Unable to load archive.");
      setClues((await response.json()).clues);
    }).catch((reason) => setError(reason.message));
  }, []);
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-3xl font-semibold">Evidence Archive</h1>
      {error && <p className="mt-4 text-red-700">{error}</p>}
      <div className="mt-6 space-y-4">
        {clues.map((clue) => (
          <article key={clue.id} className="rounded-lg border border-zinc-300 p-5">
            <strong>{clue.id}</strong>
            <h2 className="mt-1 font-semibold">{clue.titleEn} / {clue.titleZh}</h2>
            {clue.bodyEn && <p className="mt-3 whitespace-pre-wrap text-sm">{clue.bodyEn}</p>}
            {clue.bodyZh && <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-600">{clue.bodyZh}</p>}
          </article>
        ))}
        {clues.length === 0 && !error && <p className="text-zinc-500">No released archive clues are available.</p>}
      </div>
    </div>
  );
}
