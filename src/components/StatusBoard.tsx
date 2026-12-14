"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RedIndicator } from "@/components/RedIndicator";
import {
  GAME_DURATION_SECONDS,
  type GameState,
} from "@/utils/game/constants";
import { createClient } from "@/utils/supabase/client";

type BoardState = {
  statuses: Record<string, string | null>;
  operationStatus: { en: string; zh: string };
  currentEventCode: string | null;
  latestAnnouncement: {
    titleEn: string;
    titleZh: string;
    bodyEn: string;
    bodyZh: string;
  } | null;
  c31Status: string;
  c31ReleasedAt: string | null;
  morseWarning: boolean;
  morseSignalStartSeconds: number;
  morseControlWarning?: boolean;
  timer: { running: boolean; elapsedSeconds: number; remainingSeconds: number };
  finalCodeOpen: boolean;
  signalAvailable: boolean;
  morseTextFallbackAvailable: boolean;
  gameState: GameState;
  ending: {
    titleEn: string;
    titleZh: string;
    bodyEn: string | null;
    bodyZh: string | null;
  } | null;
};

type OverviewEvent = {
  event_code: string;
  release_minute: number | null;
  title_en: string;
  title_zh: string;
  body_en: string;
  body_zh: string;
  officialAnnouncement: { en: string; zh: string };
  playerExperience: { en: string; zh: string };
  playerActions: { en: string; zh: string };
  clueIds: string[];
  departments: string[];
  locations: string[];
  statusImpact: { en: string; zh: string };
  followUp: { en: string; zh: string };
  conditional?: boolean;
};

function OverviewEventDetail({
  label,
  value,
  translation,
}: {
  label: string;
  value: string | string[];
  translation?: string;
}) {
  return (
    <section className="compact-event-detail">
      <span className="compact-event-detail-label">{label}</span>
      {Array.isArray(value) ? (
        <ul>
          {value.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
        </ul>
      ) : (
        <p>{value}</p>
      )}
      {translation && <p lang="zh">{translation}</p>}
    </section>
  );
}

const indicators = [
  ["cityStability", "City stability", "城市穩定度"],
  ["infectionIndex", "Infection index", "感染指數（虛構）"],
  ["powerGrid", "Power grid", "電力系統（虛構）"],
  ["networkIntegrity", "Network integrity", "網絡完整度（虛構）"],
  ["publicTrust", "Public trust", "公眾信任度（虛構）"],
  ["radiationIndex", "Radiation index", "輻射指數（虛構）"],
] as const;

function formatTime(seconds: number) {
  const safeSeconds = Math.max(0, seconds);
  return `${String(Math.floor(safeSeconds / 60)).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function overviewEventOrder(event: OverviewEvent) {
  if (event.event_code === "E16-UPDATE") return 16.5;
  const match = event.event_code.match(/^E(\d{2})/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function overviewEventTime(event: OverviewEvent) {
  if (event.event_code === "E18") return "AFTER T+75";
  if (event.release_minute === null) return "CONDITIONAL";
  return `T+${String(event.release_minute).padStart(2, "0")}`;
}

function overviewEventCode(event: OverviewEvent) {
  return event.event_code === "E16-UPDATE"
    ? "E16 · UPDATE"
    : event.event_code;
}

export function StatusBoard({ compact = false }: { compact?: boolean }) {
  const [board, setBoard] = useState<BoardState | null>(null);
  const [releasedEvents, setReleasedEvents] = useState<OverviewEvent[]>([]);
  const [error, setError] = useState("");
  const [eventsError, setEventsError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/public-state", { cache: "no-store" });
        if (!response.ok) throw new Error("Status could not be refreshed.");
        const nextBoard = (await response.json()) as BoardState;
        if (active) {
          setBoard(nextBoard);
          setUpdatedAt(new Date());
          setError("");
        }
      } catch {
        if (active) setError("Live status is temporarily unavailable.");
      }
    }

    async function refreshEvents() {
      try {
        const response = await fetch("/api/events", { cache: "no-store" });
        if (!response.ok) throw new Error("Released events could not be refreshed.");
        const nextEvents = (await response.json()) as OverviewEvent[];
        if (active) {
          setReleasedEvents(nextEvents);
          setEventsError("");
        }
      } catch {
        if (active) setEventsError("Released events are temporarily unavailable.");
      }
    }

    void refresh();
    if (compact) void refreshEvents();
    const refreshId = window.setInterval(() => {
      void refresh();
      if (compact) void refreshEvents();
    }, 5000);
    const supabase = createClient();
    const channel = supabase
      .channel("projector-public-event-feed")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "public_event_feed" },
        () => {
          void refresh();
          if (compact) void refreshEvents();
        },
      )
      .subscribe();
    const clockId = window.setInterval(() => {
      setBoard((current) => {
        if (!current) return current;

        const elapsedSeconds =
          current.timer.elapsedSeconds + Number(current.timer.running);
        const signalStartSeconds = current.morseSignalStartSeconds;
        const textFallbackSeconds = Math.min(
          GAME_DURATION_SECONDS,
          signalStartSeconds + 20,
        );

        return {
          ...current,
          timer: {
            ...current.timer,
            elapsedSeconds,
            remainingSeconds: Math.max(
              0,
              current.timer.remainingSeconds - Number(current.timer.running),
            ),
          },
          morseWarning:
            elapsedSeconds >= Math.max(0, signalStartSeconds - 30),
          signalAvailable: elapsedSeconds >= signalStartSeconds,
          morseTextFallbackAvailable:
            elapsedSeconds >= textFallbackSeconds,
        };
      });
    }, 1000);
    return () => {
      active = false;
      window.clearInterval(refreshId);
      window.clearInterval(clockId);
      void supabase.removeChannel(channel);
    };
  }, [compact]);

  const tone =
    board?.gameState === "ACTIVE"
      ? "warning"
      : board?.gameState === "COMPLETED"
        ? "completed"
        : "locked";
  const latestEvent = releasedEvents
    .slice()
    .sort((left, right) => overviewEventOrder(left) - overviewEventOrder(right))
    .at(-1) ?? null;

  if (compact) {
    return (
      <div className="compact-live-board" aria-label="Live operation">
        <section className="compact-clock panel">
          <span className="compact-panel-label">TIME REMAINING</span>
          <strong className="compact-clock-value mono">
            {board ? formatTime(board.timer.remainingSeconds) : "--:--"}
          </strong>
          <span className="compact-clock-state">
            {board?.gameState ?? (error ? "UNAVAILABLE" : "CONNECTING")}
            {board?.timer.running && ` · T+${formatTime(board.timer.elapsedSeconds)}`}
          </span>
        </section>

        <section aria-label="Latest released event" className="compact-latest-event panel">
          <div className="compact-event-heading">
            <span className="compact-panel-label">LATEST EVENT</span>
            <Link className="compact-event-log-link" href="/events">EVENT LOG ↗</Link>
          </div>
          {eventsError && <p className="compact-live-error" role="status">{eventsError}</p>}
          {latestEvent ? (
            <article className="compact-current-event">
              <div className="compact-event-card-meta">
                <span className="mono">{overviewEventCode(latestEvent)}</span>
                <span className="mono">{overviewEventTime(latestEvent)}</span>
                <span className={`compact-event-status${latestEvent.conditional ? " is-conditional" : ""}`}>
                  {latestEvent.conditional
                    ? "CONDITIONAL"
                    : latestEvent.event_code === "E18"
                      ? "POST-GAME"
                      : "RELEASED"}
                </span>
              </div>
              <div className="compact-event-title">
                <h2>{latestEvent.title_en}</h2>
                <h3 lang="zh">{latestEvent.title_zh}</h3>
              </div>
              <div className="compact-event-details-grid">
                <OverviewEventDetail
                  label="RELEASED EVENT MESSAGE / 已發布事件訊息"
                  value={latestEvent.body_en}
                  translation={latestEvent.body_zh}
                />
                <OverviewEventDetail
                  label="OFFICIAL ANNOUNCEMENT / 官方公告"
                  value={latestEvent.officialAnnouncement.en}
                  translation={latestEvent.officialAnnouncement.zh}
                />
                <OverviewEventDetail
                  label="PLAYER EXPERIENCE / 玩家體驗"
                  value={latestEvent.playerExperience.en}
                  translation={latestEvent.playerExperience.zh}
                />
                <OverviewEventDetail
                  label="PLAYER ACTIONS / 玩家行動"
                  value={latestEvent.playerActions.en}
                  translation={latestEvent.playerActions.zh}
                />
                <OverviewEventDetail
                  label="RELEASED EVIDENCE / 已發放證物"
                  value={
                    latestEvent.clueIds.filter((clueId) => clueId !== "C31").length > 0
                      ? latestEvent.clueIds.filter((clueId) => clueId !== "C31")
                      : [latestEvent.event_code === "E12" ? "Status Board · paper prompt" : "No evidence IDs"]
                  }
                />
                <OverviewEventDetail
                  label="DEPARTMENTS / 部門"
                  value={latestEvent.departments.length ? latestEvent.departments : ["NOT SPECIFIED"]}
                />
                <OverviewEventDetail
                  label="LOCATIONS / 地點"
                  value={latestEvent.locations.length ? latestEvent.locations : ["NOT SPECIFIED"]}
                />
                <OverviewEventDetail
                  label="PUBLIC STATUS IMPACT / 公開狀態影響"
                  value={latestEvent.statusImpact.en}
                  translation={latestEvent.statusImpact.zh}
                />
                <OverviewEventDetail
                  label="FOLLOW-UP / 後續連結"
                  value={latestEvent.followUp.en}
                  translation={latestEvent.followUp.zh}
                />
              </div>
            </article>
          ) : (
            <p className="compact-event-empty">
              {eventsError ? "EVENT FEED UNAVAILABLE" : "NO RELEASED EVENTS"}
            </p>
          )}
        </section>

        <section aria-label="Morse signal" className="compact-morse panel">
          <span className="compact-panel-label">MORSE-S1</span>
          <RedIndicator
            gameState={board?.gameState ?? "READY"}
            morseWarning={board?.morseWarning ?? false}
            signalAvailable={board?.signalAvailable ?? false}
            textFallbackAvailable={board?.morseTextFallbackAvailable ?? false}
          />
          {board?.morseControlWarning && (
            <p className="morse-control-warning" role="status">
              Guardian timing controls unavailable; the default T+12:30 signal schedule is active.
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <header className="page-heading">
        <div>
          <span className="section-label">LIVE MONITORING · ROOM 215</span>
          <h2>System status</h2>
          <p>Public operational values only. All displayed indicators are fictional game values.</p>
        </div>
      </header>

      <section className="status-overview panel">
        <div>
          <span className="eyebrow">CURRENT OPERATION</span>
          <h2>{board?.operationStatus.en ?? (error ? "UNAVAILABLE" : "CONNECTING")}</h2>
          <p>{board?.operationStatus.zh ?? "狀態暫時無法顯示"}</p>
        </div>
        <div className="status-overview-right">
          <span className={`status-badge ${tone}`}>
            {board?.gameState ?? (error ? "UNAVAILABLE" : "CONNECTING")}
          </span>
          <span className="updated-note">
            LAST UPDATE · {updatedAt ? updatedAt.toLocaleTimeString() : "WAITING"}
          </span>
        </div>
      </section>

      {board?.c31Status && board.c31Status !== "SEALED" && (
        <section className="panel mt-6 border-amber-400 bg-amber-50/80">
          <span className="section-label">CONTROLLED DISCLOSURE ALERT</span>
          <h2 className="mt-1 text-lg font-semibold">C31 · {board.c31Status}</h2>
          {board.c31ReleasedAt && (
            <p className="panel-copy">Approved summary released at {new Date(board.c31ReleasedAt).toLocaleTimeString()}.</p>
          )}
        </section>
      )}

      <section className="overview-section">
        <div className="section-heading-row">
          <div>
            <span className="section-label">SYSTEM READINGS</span>
            <h2>Operational indicators</h2>
          </div>
          <span className="panel-copy">Guardian-managed fictional values · no derived percentages</span>
        </div>
        <div className="metric-grid status-metric-grid">
          {indicators.map(([key, titleEn, titleZh]) => (
            <article className="metric-panel panel status-metric" key={key}>
              <span className="metric-name">{titleEn}</span>
              <span className="metric-value">{board?.statuses[key] || "—"}</span>
              <span className="metric-translation">{titleZh}</span>
            </article>
          ))}
        </div>
        <p className="panel-copy mt-3">
          Automatic status changes are disabled. Values change only through a producer-approved, signed status table.
        </p>
      </section>

      <div className="split-grid status-lower">
        <section className="panel timer-panel">
          <div>
            <span className="section-label">SHARED OPERATION TIMER</span>
            <p className="timer-value mono">
              {board ? formatTime(board.timer.elapsedSeconds) : "--:--"}
            </p>
            <p className="panel-copy">
              {board?.timer.running
                ? "Elapsed time · timer running"
                : board?.gameState === "PAUSED"
                  ? "Elapsed time · paused"
                  : "Elapsed time · operation not running"}
            </p>
          </div>
          <div className="timer-remaining">
            <span className="eyebrow">TIME REMAINING</span>
            <strong className="mono">{board ? formatTime(board.timer.remainingSeconds) : "--:--"}</strong>
          </div>
        </section>

        <section className="panel status-event-panel">
          <span className="section-label">LATEST PUBLIC EVENT</span>
          <strong className="event-code mono">{board?.currentEventCode ?? "NO RELEASED EVENT"}</strong>
          {board?.latestAnnouncement ? (
            <>
              <h2>{board.latestAnnouncement.titleEn}</h2>
              <p>{board.latestAnnouncement.bodyEn}</p>
            </>
          ) : (
            <p className="panel-copy">No event has been released to the public feed yet.</p>
          )}
          <Link className="text-link" href="/events">View released event log ↗</Link>
        </section>
      </div>

      {board?.ending && (
        <section className="panel ending-panel">
          <span className="section-label">GUARDIAN-RELEASED OUTCOME</span>
          <h2>{board.ending.titleEn} / {board.ending.titleZh}</h2>
          {board.ending.bodyEn && <p>{board.ending.bodyEn}</p>}
          {board.ending.bodyZh && <p>{board.ending.bodyZh}</p>}
        </section>
      )}

      {error && <p className="error-state" role="status">{error}</p>}
      {board?.morseWarning && (
        <section className="panel mt-5" aria-label="MORSE-S1 signal">
          <span className="section-label">MORSE-S1 · FICTIONAL SIGNAL</span>
          <RedIndicator
            gameState={board.gameState}
            morseWarning={board.morseWarning}
            signalAvailable={board.signalAvailable}
            textFallbackAvailable={board.morseTextFallbackAvailable}
          />
          {board.morseControlWarning && (
            <p className="morse-control-warning" role="status">
              Guardian timing controls unavailable; the default T+12:30 signal schedule is active.
            </p>
          )}
          <p className="panel-copy mt-2">
            Static Morse characters are provided as an accessibility alternative. No decoded phrase is shown.
          </p>
        </section>
      )}
      {board?.finalCodeOpen && (
        <div className="status-final-link">
          <Link className="primary-action" href="#final-code">Open H-001 authorization ↗</Link>
        </div>
      )}
      <p className="fictional-note">
        All indicators are fictional game values and do not describe actual venue conditions.
      </p>
    </div>
  );
}