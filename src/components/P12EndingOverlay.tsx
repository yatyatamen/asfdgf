"use client";

import { useEffect, useState } from "react";

type EndingStatus = "STAR_SQUAD" | "HTW_INSIDERS" | "NO_ONE";

const endingCopy: Record<EndingStatus, { heading: string; subheading: string; result: string; body?: string }> = {
  STAR_SQUAD: {
    heading: "AUTHORIZATION ACCEPTED",
    subheading: "H-001 RECOVERY COMPLETE",
    result: "STAR SQUAD SUCCESS",
    body: "The original H-001 index has been authenticated. The independent recovery protocol is now authorized. HTW Executive Control has lost the ability to quietly replace the surviving record.",
  },
  HTW_INSIDERS: {
    heading: "EXECUTIVE AUTHORIZATION ACCEPTED",
    subheading: "H-001 RETAINED",
    result: "HTW / INSIDERS WIN",
    body: "The executive custody order has been accepted before the independent recovery authorization. HTW keeps control of the surviving H-001 index.",
  },
  NO_ONE: {
    heading: "RECOVERY NOT COMPLETED",
    subheading: "NO AUTHORIZATION ACCEPTED",
    result: "NO ONE WINS",
    body: "Neither side completed its authorization before the deadline. The future of the surviving records remains unresolved.",
  },
};

export function P12EndingOverlay() {
  const [status, setStatus] = useState<EndingStatus | null>(null);

  useEffect(() => {
    let active = true;
    const showSuccess = () => setStatus("STAR_SQUAD");
    window.addEventListener("p12-success", showSuccess);

    async function refresh() {
      try {
        const response = await fetch("/api/public-state", { cache: "no-store" });
        if (!response.ok) return;
        const result = (await response.json()) as {
          ending?: { result?: string } | null;
        };
        const endingStatus =
          result.ending?.result === "STAR SQUAD SUCCESS"
            ? "STAR_SQUAD"
            : result.ending?.result === "HTW / INSIDERS WIN"
              ? "HTW_INSIDERS"
              : result.ending?.result === "NO ONE WINS"
                ? "NO_ONE"
                : null;
        if (active && endingStatus) {
          setStatus(endingStatus);
        }
      } catch {
        // The next no-store refresh will retry.
      }
    }

    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 2000);
    return () => {
      active = false;
      window.removeEventListener("p12-success", showSuccess);
      window.clearInterval(intervalId);
    };
  }, []);

  if (!status) return null;
  const copy = endingCopy[status];

  return (
    <div className="p12-ending-backdrop" role="dialog" aria-modal="true" aria-labelledby="p12-ending-heading">
      <section className="p12-ending-screen">
        <h1 id="p12-ending-heading">{copy.heading}</h1>
        <h2>{copy.subheading}</h2>
        <p className="p12-ending-result">{copy.result}</p>
        {copy.body && <p className="p12-ending-body">{copy.body}</p>}
      </section>
    </div>
  );
}
