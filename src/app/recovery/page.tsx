"use client";

import { useEffect, useState } from "react";

export default function RecoveryPage() {
  const [status, setStatus] = useState<{ locked: boolean; accepted: boolean } | null>(null);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/v7/recovery", { cache: "no-store" }).then(async (response) => {
      if (response.ok) setStatus(await response.json());
    });
  }, []);

  async function submit() {
    const response = await fetch("/api/v7/recovery", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const result = await response.json();
    setMessage(result.message ?? (result.succeeded ? "Reference accepted." : "Reference not accepted."));
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-3xl font-semibold">Final Reconstruction</h1>
      {status?.locked && <p className="mt-6 rounded border border-amber-300 p-4">Recovery is locked.</p>}
      {status && !status.locked && (
        <div className="mt-6">
          <label className="block">
            <span>Final password</span>
            <input className="mt-2 w-full rounded border border-zinc-300 p-3" value={password} onChange={(event) => setPassword(event.target.value)} type="password" />
          </label>
          <button className="mt-3 rounded bg-zinc-900 px-4 py-2 text-white" onClick={submit} type="button">Submit one final password</button>
          {message && <p className="mt-4">{message}</p>}
        </div>
      )}
    </div>
  );
}
