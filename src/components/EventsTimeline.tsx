"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";

type BilingualText = { en: string; zh: string };

type EventItem = {
  event_code: string | null;
  title_en: string;
  title_zh: string;
  body_en: string;
  body_zh: string;
  officialAnnouncement: BilingualText;
  release_minute: number | null;
  released_at: string | null;
  conditional?: boolean;
  playerExperience: BilingualText;
  playerActions: BilingualText;
  clueIds: string[];
  departments: string[];
  locations: string[];
  statusImpact: BilingualText;
  followUp: BilingualText;
};

type StaffEvent = {
  eventCode: string;
  releaseMinute: number | null;
  titleEn: string;
  titleZh: string;
  activationProcedure: BilingualText;
  playerAnnouncement: BilingualText;
  guardianAction: BilingualText;
  setup: string[];
  statusChanges: string[];
  expectedOutcome: string;
  followUpConnections: string[];
  contingency: string;
};

type StaffResponse = {
  events: StaffEvent[];
};

function elapsedLabel(event: EventItem) {
  if (event.event_code === "E18" && event.release_minute === null) {
    return "POST-GAME · AFTER T+75";
  }
  if (event.release_minute === null) return "CONDITIONAL RELEASE";
  return `T+${String(event.release_minute).padStart(2, "0")}:00`;
}

function eventOrder(event: EventItem) {
  if (event.event_code === "E16-UPDATE") return 16.5;
  const match = event.event_code?.match(/^E(\d{2})/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function eventNumber(event: EventItem) {
  return event.event_code === "E16-UPDATE"
    ? "E16 · UPDATE"
    : event.event_code ?? "PUBLIC UPDATE";
}

function Field({
  label,
  value,
}: {
  label: string;
  value: string | string[];
}) {
  return (
    <div>
      <h4 className="text-sm font-semibold uppercase tracking-wide text-zinc-700">
        {label}
      </h4>
      {Array.isArray(value) ? (
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-zinc-700">
          {value.map((item) => <li key={item}>{item}</li>)}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-zinc-700">{value}</p>
      )}
    </div>
  );
}

export function EventsTimeline() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [error, setError] = useState("");
  const [showStaffView, setShowStaffView] = useState(false);
  const [staffData, setStaffData] = useState<StaffResponse | null>(null);
  const [staffError, setStaffError] = useState("");
  const [staffLoading, setStaffLoading] = useState(false);
  const orderedEvents = events.slice().sort((left, right) => eventOrder(left) - eventOrder(right));

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/events", { cache: "no-store" });
        if (!response.ok) throw new Error("Events could not be loaded.");
        const nextEvents = (await response.json()) as EventItem[];
        if (active) {
          setEvents(nextEvents);
          setError("");
        }
      } catch {
        if (active) setError("The public event feed is temporarily unavailable.");
      }
    }

    void refresh();
    const timerId = window.setInterval(() => void refresh(), 5000);
    const supabase = createClient();
    const channel = supabase
      .channel("public-event-feed")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "public_event_feed" },
        () => void refresh(),
      )
      .subscribe();
    return () => {
      active = false;
      window.clearInterval(timerId);
      void supabase.removeChannel(channel);
    };
  }, []);

  async function toggleStaffView() {
    if (showStaffView) {
      setShowStaffView(false);
      return;
    }
    setStaffLoading(true);
    setStaffError("");
    try {
      const response = await fetch("/api/events/staff", { cache: "no-store" });
      const result = (await response.json()) as StaffResponse & { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Guardian access is required for staff event scripts.");
      }
      setStaffData(result);
      setShowStaffView(true);
    } catch (loadError) {
      setStaffError(
        loadError instanceof Error
          ? loadError.message
          : "Staff event scripts could not be loaded.",
      );
    } finally {
      setStaffLoading(false);
    }
  }

  return (
    <div className="page-shell events-page">
      <header className="page-heading">
        <div>
          <span className="section-label">PUBLIC RELEASE LOG</span>
          <h2>Event timeline</h2>
          <p>Player details appear only after release. Authorized E14/E16 updates appear as they are published.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold"
            disabled={staffLoading}
            onClick={() => void toggleStaffView()}
            type="button"
          >
            {staffLoading
              ? "LOADING STAFF VIEW…"
              : showStaffView
                ? "HIDE STAFF VIEW"
                : "GUARDIAN STAFF VIEW"}
          </button>
          <span className="status-badge released">AUTO-REFRESH</span>
        </div>
      </header>

      {staffError && (
        <div className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          {staffError}{" "}
          <Link className="font-semibold underline" href="/admin">Sign in to Guardian controls.</Link>
        </div>
      )}
      {error && <p className="error-state" role="status">{error}</p>}
      {events.length === 0 ? (
        <div className="empty-state">
          No public events have been released yet. The feed refreshes automatically.
        </div>
      ) : (
        <ol className="events-grid">
          {orderedEvents.map((event, index) => {
            const latest = index === orderedEvents.length - 1;
            const clueIds = event.clueIds;
            const status = event.conditional
              ? "CONDITIONAL UPDATE"
              : event.event_code === "E18"
                ? "POST-GAME RELEASED"
                : "RELEASED";
            return (
              <li className="event-grid-item" key={`${event.event_code ?? "update"}-${index}`}>
                <article className={`event-card panel${latest ? " is-latest" : ""}`}>
                  <div className="event-card-topline">
                    <span className="event-card-number mono">{eventNumber(event)}</span>
                    <span className="event-card-time mono">{elapsedLabel(event)}</span>
                  </div>
                  <h2 className="event-card-title" lang="zh">{event.title_zh}</h2>

                  <div className="event-card-description">
                    <span className="event-card-label">PLAYER ACTION / 玩家行動</span>
                    <p lang="zh">{event.playerActions.zh}</p>
                  </div>

                  {clueIds.length > 0 && (
                    <div className="event-card-evidence">
                      <span className="event-card-label">RELEASED EVIDENCE / 已發放證物</span>
                      <p className="mono">{clueIds.join(", ")}</p>
                    </div>
                  )}

                  <details className="event-card-details">
                    <summary>Full player event detail / 完整玩家事件資料</summary>
                    <div className="event-card-detail-grid">
                      <Field
                        label="Official player announcement / 官方玩家公告"
                        value={event.officialAnnouncement.zh}
                      />
                      <Field
                        label="What players experience / 玩家體驗"
                        value={event.playerExperience.zh}
                      />
                      <Field
                        label="Expected player actions / 玩家應做事項"
                        value={event.playerActions.zh}
                      />
                      <Field
                        label="Released clues / 已發放線索"
                        value={clueIds.length ? clueIds : ["No public clue release specified. / 未有指定公開線索"]}
                      />
                      <Field label="Departments / 部門" value={event.departments} />
                      <Field label="Locations / 地點" value={event.locations} />
                      <Field
                        label="Public status impact / 公開狀態影響"
                        value={event.statusImpact.zh || "未有指定"}
                      />
                      <Field
                        label="Follow-up / 後續連結"
                        value={event.followUp.zh || "未有指定"}
                      />
                    </div>
                  </details>

                  <div className="event-card-status">
                    <span className={`status-badge ${event.conditional ? "warning" : event.event_code === "E18" ? "completed" : "released"}`}>
                      {status}
                    </span>
                    {latest && <span className="event-card-latest">LATEST RELEASE</span>}
                    {event.released_at && (
                      <time className="event-card-released-at mono" dateTime={event.released_at}>
                        {new Date(event.released_at).toLocaleTimeString()}
                      </time>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      )}

      {showStaffView && staffData && (
        <section className="mt-10 space-y-5 border-t-2 border-amber-400 pt-7">
          <header>
            <span className="section-label">GUARDIAN ONLY</span>
            <h2 className="mt-1 text-2xl font-semibold">Staff event scripts and operations</h2>
            <p className="mt-1 text-sm text-zinc-600">
              This protected view includes unreleased scripts. Do not display it to players.
            </p>
          </header>
          {staffData.events.map((event) => (
            <details className="rounded-xl border border-amber-200 bg-amber-50/40 p-5" key={event.eventCode}>
              <summary className="cursor-pointer font-semibold">
                {event.eventCode} · {event.releaseMinute === null ? "POST-GAME · AFTER T+75" : `T+${String(event.releaseMinute).padStart(2, "0")}`} · {event.titleEn} / {event.titleZh}
              </summary>
              <div className="mt-4 grid gap-5 md:grid-cols-2">
                <Field
                  label="Player announcement / 玩家公告"
                  value={`${event.playerAnnouncement.en}\n${event.playerAnnouncement.zh}`}
                />
                <Field
                  label="Activation procedure / 啟動程序"
                  value={`${event.activationProcedure.en}\n${event.activationProcedure.zh}`}
                />
                <Field
                  label="Guardian execution script / Guardian 執行指示"
                  value={`${event.guardianAction.en}\n${event.guardianAction.zh}`}
                />
                <Field label="Props and setup / 道具及佈置" value={event.setup} />
                <Field label="Status changes / 狀態變化" value={event.statusChanges} />
                <Field label="Expected outcome / 預期結果" value={event.expectedOutcome} />
                <Field label="Documented follow-up / 已記錄後續連結" value={event.followUpConnections} />
                <Field label="Contingency and recovery / 後備及復原" value={event.contingency} />
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
