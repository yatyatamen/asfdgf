"use client";

import { useEffect, useState } from "react";

export default function ExchangePage() {
  const [data, setData] = useState<{ firstBriefingEnabled: boolean; finalExchangeEnabled: boolean; items: Array<{ department: string; window: string; item_type: string; approved_text: string }> } | null>(null);
  useEffect(() => {
    fetch("/api/v7/exchange", { cache: "no-store" }).then(async (response) => {
      if (response.ok) setData(await response.json());
    });
  }, []);
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-3xl font-semibold">Controlled Exchange</h1>
      {data && (
        <>
          <p className="mt-4">First briefing: <strong>{data.firstBriefingEnabled ? "OPEN" : "CLOSED"}</strong></p>
          <p>Final exchange: <strong>{data.finalExchangeEnabled ? "OPEN" : "CLOSED"}</strong></p>
          <div className="mt-6 space-y-3">
            {data.items.map((item, index) => (
              <article key={index} className="rounded border border-zinc-300 p-4">
                <strong>{item.department} / {item.window}</strong>
                <p className="mt-2 text-sm">{item.approved_text}</p>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
