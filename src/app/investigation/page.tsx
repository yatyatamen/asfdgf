"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type State = {
  departments: Array<{ id: string; name_en: string; name_zh: string; route_state: string }>;
  ownDepartment: string | null;
};

export default function InvestigationPage() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/v7/state", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json()).error ?? "Unable to load investigation.");
        setState(await response.json());
      })
      .catch((reason) => setError(reason.message));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <p className="text-sm tracking-[0.2em] text-zinc-500">HTW / PROJECT EVERGREEN</p>
      <h1 className="mt-2 text-4xl font-semibold">The Last Light</h1>
      {error && <p className="mt-6 rounded border border-red-300 p-4 text-red-700">{error}</p>}
      {state && (
        <>
          <p className="mt-3 text-zinc-600">Your department: <strong>{state.ownDepartment ?? "Not assigned"}</strong></p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {state.departments.map((department) => (
              <Link key={department.id} href={`/department/${department.id}`} className="rounded-lg border border-zinc-300 p-5 hover:border-zinc-700">
                <div className="flex items-center justify-between">
                  <div>
                    <strong>{department.name_en}</strong>
                    <span className="ml-2 text-zinc-500">{department.name_zh}</span>
                  </div>
                  <span className="text-xs font-semibold">{department.route_state}</span>
                </div>
              </Link>
            ))}
          </div>
          <section className="mt-8 rounded-lg border border-zinc-300 p-5">
            <h2 className="font-semibold">Next action</h2>
            <p className="mt-2 text-sm text-zinc-600">
              {state.ownDepartment
                ? "Open your department route and review only clues released for your team."
                : "Sign in with an assigned player account."}
            </p>
          </section>
        </>
      )}
    </div>
  );
}
