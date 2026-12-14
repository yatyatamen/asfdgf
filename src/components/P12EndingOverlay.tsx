"use client";

import { useEffect, useState } from "react";

type EndingStatus =
  | "ENDED_SUCCESS"
  | "HTW_WINS"
  | "NO_ONE_WINS"
  | "ENDED_HTW"
  | "ENDED_NO_WIN";

const endingCopy: Record<EndingStatus, { heading: string; subheading: string; result: string; body?: string }> = {
  ENDED_SUCCESS: {
    heading: "AUTHORIZATION ACCEPTED",
    subheading: "H-001 RECOVERY COMPLETE",
    result: "STAR SQUAD SUCCESS",
    body: "The original H-001 index has been authenticated. The independent recovery protocol is now authorized. HTW Executive Control has lost the ability to quietly replace the surviving record.",
  },
  HTW_WINS: {
    heading: "EXECUTIVE CONTROL CONFIRMED",
    subheading: "H-001 REMAINS UNDER HTW CONTROL",
    result: "HTW / INSIDERS WIN",
  },
  NO_ONE_WINS: {
    heading: "RECOVERY NOT COMPLETED",
    subheading: "AUTHORIZATION NOT ACCEPTED",
    result: "NO ONE WINS",
  },
  ENDED_HTW: {
    heading: "EXECUTIVE CONTROL CONFIRMED",
    subheading: "H-001 REMAINS UNDER HTW CONTROL",
    result: "HTW / INSIDERS WIN",
  },
  ENDED_NO_WIN: {
    heading: "RECOVERY NOT COMPLETED",
    subheading: "AUTHORIZATION NOT ACCEPTED",
    result: "NO ONE WINS",
  },
};

export function P12EndingOverlay() {
  const [status, setStatus] = useState<EndingStatus | null>(null);

  useEffect(() => {
    let active = true;
    const showSuccess = () => setStatus("ENDED_SUCCESS");
    window.addEventListener("p12-success", showSuccess);

    async function refresh() {
      try {
        const response = await fetch("/api/public-state", { cache: "no-store" });
        if (!response.ok) return;
        const result = (await response.json()) as {
          gameStatus?: EndingStatus;
          p12?: { gameStatus?: EndingStatus };
        };
        const gameStatus = result.gameStatus ?? result.p12?.gameStatus;
        if (
          active &&
          (gameStatus === "ENDED_SUCCESS" ||
            gameStatus === "HTW_WINS" ||
            gameStatus === "NO_ONE_WINS" ||
            gameStatus === "ENDED_HTW" ||
            gameStatus === "ENDED_NO_WIN")
        ) {
          setStatus(gameStatus);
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
