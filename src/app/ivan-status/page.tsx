"use client";

import { useEffect, useState } from "react";

type IvanStatusData = {
  truth: string[];
  ivanActions: string;
  unresolved: Record<string, string>;
  starShieldNote: string | null;
  x2: { text: string } | null;
  finalMessage: string;
};

export default function IvanStatusPage() {
  const [data, setData] = useState<IvanStatusData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/v7/ivan-status", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error((await response.json()).error ?? "Ivan Status is locked.");
      setData(await response.json());
    }).catch((reason) => setError(reason.message));
  }, []);
  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-3xl font-semibold">Ivan Personal Status System</h1>
      {error && <p className="mt-6 rounded border border-red-300 p-4 text-red-700">{error}</p>}
      {data && (
        <div className="mt-6 space-y-5">
          <section className="rounded border border-zinc-300 p-5"><h2 className="font-semibold">Project Evergreen truth</h2><ul className="mt-2 list-disc pl-5">{data.truth.map((line: string) => <li key={line}>{line}</li>)}</ul></section>
          <section className="rounded border border-zinc-300 p-5"><h2 className="font-semibold">Ivan&apos;s actions</h2><p className="mt-2">{data.ivanActions}</p></section>
          <section className="rounded border border-zinc-300 p-5"><h2 className="font-semibold">Unresolved status</h2><dl className="mt-2 grid gap-2 sm:grid-cols-2">{Object.entries(data.unresolved).map(([key, value]) => <div key={key}><dt className="text-xs uppercase text-zinc-500">{key}</dt><dd>{String(value)}</dd></div>)}</dl></section>
          {data.starShieldNote && <section className="rounded border border-zinc-300 p-5"><strong>{data.starShieldNote}</strong></section>}
          {data.x2 && <section className="rounded border border-zinc-300 p-5"><strong>{data.x2.text}</strong></section>}
          <p className="text-lg font-semibold">{data.finalMessage}</p>
        </div>
      )}
    </div>
  );
}
