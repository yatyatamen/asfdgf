"use client";

import { useEffect, useState } from "react";
import type { GameState } from "@/utils/game/constants";
import { RandomWarningLight } from "@/components/RandomWarningLight";

type ProjectorState = {
  statuses: Record<string, string | null>;
  operationStatus: { en: string; zh: string };
  currentEventCode: string | null;
  latestAnnouncement: {
    titleEn: string;
    titleZh: string;
    bodyEn: string;
    bodyZh: string;
    releaseMinute?: number;
  } | null;
  timer: { running: boolean; elapsedSeconds: number; remainingSeconds: number };
  gameState: GameState;
  warningLightEnabled: boolean;
  warningLightTriggeredAt: string | null;
};

const locations = [
  {
    name: "R&D BASE",
    description: "RESEARCH AND H-001 INVESTIGATION",
    location: "B07",
  },
  {
    name: "CYBER BASE",
    description: "GRINCH AND DIGITAL INVESTIGATION",
    location: "SECOND FLOOR LARGE ROOM",
  },
  {
    name: "SECURITY BASE",
    location: "WELCOME CENTRE — FIRST FLOOR",
  },
  {
    name: "INFRASTRUCTURE BASE",
    location: "BRIDGE AREA — SECOND FLOOR",
  },
];

const readings = [
  ["powerGrid", "POWER GRID"],
  ["networkIntegrity", "NETWORK INTEGRITY"],
  ["infectionIndex", "INFECTION INDEX"],
  ["cityStability", "CITY STABILITY"],
  ["publicTrust", "PUBLIC TRUST"],
  ["radiationIndex", "RADIATION INDEX"],
] as const;

function formatTime(seconds: number) {
  const safe = Math.max(0, seconds);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function ProjectorOverview() {
  const [state, setState] = useState<ProjectorState | null>(null);
  const [connectionError, setConnectionError] = useState(false);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/public-state", { cache: "no-store" });
        if (!response.ok) throw new Error("Projector state unavailable.");
        const nextState = (await response.json()) as ProjectorState;
        if (active) {
          setState(nextState);
          setConnectionError(false);
        }
      } catch {
        if (active) setConnectionError(true);
      }
    }

    void refresh();
    const refreshId = window.setInterval(() => void refresh(), 3000);
    const clockId = window.setInterval(() => {
      setState((current) =>
        current?.timer.running
          ? {
              ...current,
              timer: {
                ...current.timer,
                elapsedSeconds: current.timer.elapsedSeconds + 1,
                remainingSeconds: Math.max(0, current.timer.remainingSeconds - 1),
              },
            }
          : current,
      );
    }, 1000);
    return () => {
      active = false;
      window.clearInterval(refreshId);
      window.clearInterval(clockId);
    };
  }, []);

  const ended =
    state?.gameState === "COMPLETED" ||
    (state !== null && state.timer.remainingSeconds <= 0);

  return (
    <main className="projector-screen">
      <RandomWarningLight
        enabled={state?.warningLightEnabled ?? false}
        gameState={state?.gameState ?? "READY"}
        triggeredAt={state?.warningLightTriggeredAt ?? null}
      />
      <header className="projector-header">
        <div className="projector-brand">
          <span className="projector-brand-mark">E</span>
          <div>
            <span>HTW · HUMAN TECHNOLOGY WORLDWIDE</span>
            <h1>PROJECT EVERGREEN</h1>
          </div>
        </div>
        <div className="projector-state">
          <span className={`projector-state-dot ${ended ? "is-ended" : state?.gameState === "ACTIVE" ? "is-active" : ""}`} />
          <span>{connectionError ? "CONNECTION LOST" : ended ? "OPERATION ENDED" : state?.gameState ?? "CONNECTING"}</span>
          <span className="projector-room">COMMAND CENTRE · 215</span>
        </div>
      </header>

      <section className="projector-primary">
        <div className="projector-timer-block">
          <span className="projector-kicker">
            {ended ? "OPERATION COMPLETE" : state?.gameState === "PAUSED" ? "OPERATION PAUSED" : "TIME REMAINING"}
          </span>
          <strong className={`projector-timer${ended ? " timer-ended" : ""}`}>
            {state ? formatTime(ended ? 0 : state.timer.remainingSeconds) : "--:--"}
          </strong>
          <div className="projector-operation">
            <span>{connectionError ? "LIVE DATA UNAVAILABLE" : state?.operationStatus.en ?? "CONNECTING TO OPERATIONS"}</span>
            <span>{connectionError ? "" : state?.operationStatus.zh ?? ""}</span>
          </div>
          <span className="projector-elapsed mono">
            ELAPSED T+{state ? formatTime(state.timer.elapsedSeconds) : "--:--"}
          </span>
        </div>

        <div className="projector-event">
          <span className="projector-kicker">CURRENT RELEASED EVENT</span>
          {state?.latestAnnouncement ? (
            <>
              <span className="projector-event-code mono">
                {state.currentEventCode ?? "PUBLIC UPDATE"}
                {state.latestAnnouncement.releaseMinute !== undefined &&
                  ` · T+${String(state.latestAnnouncement.releaseMinute).padStart(2, "0")}`}
              </span>
              <h2 lang="zh">{state.latestAnnouncement.titleZh}</h2>
              <p lang="zh">{state.latestAnnouncement.bodyZh}</p>
            </>
          ) : (
            <div className="projector-awaiting">
              <span className="projector-awaiting-line" />
              <p>{connectionError ? "Waiting for a secure connection to the public board." : "Awaiting official public release."}</p>
            </div>
          )}
        </div>
      </section>

      <section className="projector-announcement">
        <span className="projector-kicker">PUBLIC ANNOUNCEMENT</span>
        {state?.latestAnnouncement ? (
          <p>{state.latestAnnouncement.bodyZh}</p>
        ) : (
          <p>{connectionError ? "Public announcements unavailable." : "No public announcement has been released."}</p>
        )}
      </section>

      <section aria-label="Department locations" className="projector-departments">
        <div className="projector-section-heading">
          <span className="projector-kicker">DEPARTMENT LOCATIONS</span>
          <span className="projector-room-note">215 · SHARED COMMAND CENTRE · NOT A DEPARTMENT</span>
        </div>
        <div className="projector-department-list">
          {locations.map((item, index) => (
            <div className="projector-department" key={item.name}>
              <span className="projector-dept-index">0{index + 1}</span>
              <strong>{item.name}</strong>
              {item.description && (
                <span className="projector-department-description">{item.description}</span>
              )}
              <span>{item.location}</span>
            </div>
          ))}
        </div>
      </section>

      <footer className="projector-status-strip">
        <span className="projector-kicker">INCIDENT READINGS</span>
        <div className="projector-reading-list">
          {readings.map(([key, label]) => (
            <div className="projector-reading" key={key}>
              <span>{label}</span>
              <strong className="mono">{state?.statuses[key] ?? "—"}</strong>
            </div>
          ))}
        </div>
        <span className="projector-disclaimer">FICTIONAL GAME VALUES · GAMEPLAY EFFECTS NOT CONFIGURED</span>
      </footer>
    </main>
  );
}
