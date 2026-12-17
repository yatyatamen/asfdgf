"use client";

import { useEffect, useState } from "react";

type PublicEvidence = {
  clueId: string;
  titleEn: string;
  titleZh: string;
  sourceText: string | null;
  sourceTextAvailable: boolean;
  whyItMatters: string | null;
  interpretationLimit: string | null;
  relatedClueIds: string[];
  displayLocation: string;
  releasedAt: string;
  releaseMinute: number;
};

export default function EvidenceArchivePage() {
  const [evidence, setEvidence] = useState<PublicEvidence[]>([]);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState<"en" | "zh-Hant">(() =>
    typeof window !== "undefined" &&
    window.localStorage.getItem("evergreen-language") === "zh-Hant"
      ? "zh-Hant"
      : "en",
  );

  useEffect(() => {
    const updateLanguage = () => {
      setLanguage(document.documentElement.lang === "zh-Hant" ? "zh-Hant" : "en");
    };
    const observer = new MutationObserver(updateLanguage);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });
    updateLanguage();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/evidence", { cache: "no-store" });
        if (!response.ok) throw new Error("The public evidence list could not be loaded.");
        const result = (await response.json()) as PublicEvidence[];
        if (active) {
          setEvidence(result);
          setError("");
        }
      } catch {
        if (active) setError("The public evidence list is temporarily unavailable.");
      }
    }
    void refresh();
    const timerId = window.setInterval(() => void refresh(), 15000);
    return () => {
      active = false;
      window.clearInterval(timerId);
    };
  }, []);

  return (
    <main className="page-shell">
      <header className="page-heading">
        <div>
          <span className="section-label">AUTHORIZED PUBLIC RELEASES</span>
          <h1>Evidence archive</h1>
          <p>Only material explicitly approved for public release appears here. Physical evidence remains the source record.</p>
        </div>
      </header>
      {error && <p className="error-state" role="alert">{error}</p>}
      {evidence.length === 0 ? (
        <section className="panel empty-state">No evidence has been approved for digital public release.</section>
      ) : (
        <section className="space-y-4">
          {evidence.map((item) => (
            <article className="panel" key={item.clueId}>
              <span className="section-label">{item.clueId} · APPROVED PUBLIC SUMMARY</span>
              <h2 className="mt-2 text-xl font-semibold">
                {language === "zh-Hant" ? item.titleZh : item.titleEn}
              </h2>
              <p className="mt-3 text-xs text-zinc-500">
                Released T+{String(item.releaseMinute).padStart(2, "0")} · Display location: {item.displayLocation}
              </p>
              <h3 className="mt-4 font-semibold">Source text</h3>
              <p className="mt-1 leading-relaxed">
                {item.sourceTextAvailable
                  ? item.sourceText
                  : language === "zh-Hant"
                    ? "本程式庫未提供已批准的 V6 原始正文；本項目刻意不作臆測或改寫。"
                    : "The approved V6 source text is not present in this repository; this entry is intentionally not paraphrased."}
              </p>
              <h3 className="mt-4 font-semibold">Why it matters</h3>
              <p className="mt-1 leading-relaxed">
                {item.whyItMatters ?? "Approved V3 interpretation guidance is unavailable."}
              </p>
              <h3 className="mt-4 font-semibold">Interpretation limit</h3>
              <p className="mt-1 leading-relaxed">
                {item.interpretationLimit ?? "Approved V3 interpretation limits are unavailable."}
              </p>
              <h3 className="mt-4 font-semibold">Related clues</h3>
              <p className="mt-1 leading-relaxed">
                {item.relatedClueIds.length
                  ? item.relatedClueIds.join(" · ")
                  : "Approved V3 clue links are unavailable."}
              </p>
              <p className="mt-4 text-xs text-zinc-500">
                Released {new Date(item.releasedAt).toLocaleString()} · All released public evidence is available to every department.
              </p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
