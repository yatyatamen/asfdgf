"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

type GameState = {
  status: string;
  started_at: string | null;
  ended_at: string | null;
  winner: string | null;
  star_shield_active: boolean;
};
type Announcement = { id: string; title: string; message: string; posted_at: string };
type Location = { id: string; department_name: string; identification: string; physical_location: string };

const fallbackLocations: Location[] = [
  { id: "RD", department_name: "R&D BASE", identification: "R&D", physical_location: "B04" },
  { id: "CYBER", department_name: "CYBER BASE", identification: "CYBER", physical_location: "B07" },
  { id: "SECURITY", department_name: "SECURITY BASE", identification: "SECURITY", physical_location: "WELCOME CENTRE" },
  { id: "INFRASTRUCTURE", department_name: "INFRASTRUCTURE BASE", identification: "INFRASTRUCTURE", physical_location: "SECOND FLOOR BRIDGE AREA" },
];

function formatClock(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export default function OverviewPage() {
  const [state, setState] = useState<GameState | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [serverOffset, setServerOffset] = useState(0);
  const [now, setNow] = useState(0);
  const [popup, setPopup] = useState<{
    title: string;
    message: string;
    kind?: "win" | "warning";
    action?: "activate-shield";
  } | null>(null);
  const [submittedCode, setSubmittedCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingShieldCode, setPendingShieldCode] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/evergreen/state", { cache: "no-store" });
    const data = await response.json().catch(() => null);
    if (!data) return;
    setState(data.state);
    setAnnouncements(data.announcements);
    setLocations(data.locations?.length ? data.locations : fallbackLocations);
    setServerOffset(new Date(data.serverTime).getTime() - Date.now());
  }, []);

  useEffect(() => {
    setNow(Date.now());
    void refresh();
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(() => void refresh(), 3000);

    const supabase = createClient();
    if (!supabase) return () => {
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
    const channel = supabase
      .channel("evergreen-public")
      .on("postgres_changes", { event: "*", schema: "public", table: "evergreen_game_state" }, () => void refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "evergreen_announcements" }, () => void refresh())
      .subscribe();

    return () => {
      window.clearInterval(clock);
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  useEffect(() => {
    if (state?.started_at) setSubmittedCode("");
  }, [state?.started_at]);

  const serverNow = now + serverOffset;
  let countdown = 75 * 60;
  let elapsed = 0;
  if (state?.started_at) {
    const start = new Date(state.started_at).getTime();
    elapsed = Math.max(0, Math.floor((serverNow - start) / 1000));
    countdown = 75 * 60 - elapsed;
  }
  if (state?.ended_at) {
    const end = new Date(state.ended_at).getTime();
    elapsed = Math.max(0, Math.floor((end - new Date(state.started_at!).getTime()) / 1000));
    countdown = Math.max(0, 75 * 60 - elapsed);
  }
  const expired = Boolean(state?.started_at && !state.winner && state.ended_at);
  const ended = Boolean(state?.ended_at);

  async function submitCode() {
    const code = submittedCode.trim();
    if (ended || submitting || !code) return;
    setSubmitting(true);
    try {
      const response = await fetch("/api/evergreen/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "code", code }),
      });
      const data = await response.json();
      setSubmittedCode("");
      void refresh().catch((error: unknown) => {
        console.error("Failed to refresh game state after code submission", error);
      });
      if (data.result === "STAR_SQUAD_WIN") {
        setPopup({ title: "STAR SQUAD WINS!", message: "PROJECT EVERGREEN COMPLETED.", kind: "win" });
      } else if (data.result === "INSIDERS_WIN") {
        setPopup({ title: "INSIDERS WIN!", message: "PROJECT EVERGREEN HAS BEEN COMPROMISED.", kind: "win" });
      } else if (data.result === "STAR_SHIELD_BLOCK") {
        setPopup({ title: "ACCESS BLOCKED - STAR SHIELD ACTIVE", message: "The insider submission has been blocked by Star Shield.", kind: "warning" });
      } else if (data.result === "SHIELD_ACTIVE") {
        setPopup({ title: "STAR SHIELD ACTIVATED", message: "All remaining insider sabotage actions have been disabled.", kind: "win" });
      } else if (data.result === "SHIELD_CODE_VALID") {
        setPendingShieldCode(code);
        setPopup({
          title: "STAR SHIELD CODE ACCEPTED",
          message: "Activate the Star Shield now?",
          kind: "warning",
          action: "activate-shield",
        });
      } else if (data.result === "ALREADY_ACTIVE") {
        setPopup({ title: "STAR SHIELD IS ALREADY ACTIVE", message: "", kind: "warning" });
      } else if (data.result === "INVALID_ACTIVATION") {
        setPopup({ title: "INVALID ACTIVATION CODE.", message: "", kind: "warning" });
      } else if (data.result === "INVALID_CODE") {
        setPopup({ title: "INVALID CODE - TRY AGAIN.", message: "", kind: "warning" });
      } else if (data.result === "GAME_ENDED") {
        setPopup({ title: "GAME ENDED", message: "No further code submissions are accepted.", kind: "warning" });
      } else if (data.result === "SHIELD_CODE_NOT_CONFIGURED") {
        setPopup({ title: "STAR SHIELD CODE NOT CONFIGURED.", message: "The organizer must configure the activation code.", kind: "warning" });
      } else if (data.result === "SUPABASE_NOT_CONFIGURED") {
        setPopup({ title: "SYSTEM CONFIGURATION REQUIRED.", message: "Supabase credentials and the Evergreen migration must be configured.", kind: "warning" });
      } else if (data.result === "DATABASE_ERROR") {
        setPopup({ title: "DATABASE ERROR.", message: "The code could not be processed. Check that the latest Evergreen migration has been applied.", kind: "warning" });
      } else {
        setPopup({ title: "CODE SUBMISSION FAILED.", message: "The server returned an unexpected response. Please try again.", kind: "warning" });
      }
    } catch {
      setPopup({ title: "CODE SUBMISSION FAILED.", message: "Could not reach the server. Please try again.", kind: "warning" });
    } finally {
      setSubmitting(false);
    }
  }

  function dismissPopup() {
    if (popup?.action === "activate-shield") setPendingShieldCode(null);
    setPopup(null);
  }

  async function activateShield() {
    const code = pendingShieldCode;
    if (ended || submitting || !code) return;
    setSubmitting(true);
    setPopup(null);
    try {
      const response = await fetch("/api/evergreen/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "shield", code }),
      });
      const data = await response.json();
      if (data.result === "SHIELD_ACTIVE") {
        setPendingShieldCode(null);
        setPopup({ title: "STAR SHIELD ACTIVATED", message: "All remaining insider sabotage actions have been disabled.", kind: "win" });
        void refresh().catch((error: unknown) => {
          console.error("Failed to refresh game state after Star Shield activation", error);
        });
      } else {
        setPendingShieldCode(null);
        const message = data.result === "ALREADY_ACTIVE"
          ? "The Star Shield is already active."
          : data.result === "GAME_ENDED"
            ? "No further code submissions are accepted."
            : data.result === "SHIELD_CODE_NOT_CONFIGURED"
              ? "The organizer must configure the activation code."
              : "The Star Shield could not be activated. Please submit the code again.";
        setPopup({ title: "STAR SHIELD NOT ACTIVATED.", message, kind: "warning" });
      }
    } catch {
      setPopup({
        title: "STAR SHIELD ACTIVATION FAILED.",
        message: "Could not reach the server. You can retry activation.",
        kind: "warning",
        action: "activate-shield",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const status = state?.status ?? "NOT STARTED";

  return (
    <main className="overview">
      <header className="system-header">
        <div className="brand-block">
          <span className="brand-mark">HTW</span>
          <div>
            <p>PROJECT EVERGREEN</p>
            <span>GRINCH INTERNAL SYSTEM</span>
          </div>
        </div>
        <div className="system-header-actions">
          <div className={`status-badge status-${status.toLowerCase().replaceAll(" ", "-")}`}>
            <i />
            <span>CURRENT STATUS</span>
            <strong>{status}</strong>
          </div>
          <a className="secure-access-link" href="/secure">SECURE ACCESS</a>
        </div>
      </header>

      <section className="base-section" aria-labelledby="base-title">
        <div className="section-heading"><span>01</span><h2 id="base-title">BASE LOCATIONS</h2></div>
        <div className="location-grid">
          {locations.map((location) => (
            <article className="location-card" key={location.id}>
              <span className="location-id">{location.identification}</span>
              <h3>{location.department_name}</h3>
              <dl>
                <dt>PHYSICAL LOCATION</dt>
                <dd>{location.physical_location}</dd>
              </dl>
            </article>
          ))}
        </div>
      </section>

      <section className="timer-grid" aria-label="Game timers">
        <article className="timer-card countdown">
          <span>COUNTDOWN TIMER</span>
          <strong>{expired ? "TIME EXPIRED" : formatClock(countdown)}</strong>
        </article>
        <article className="timer-card elapsed">
          <span>ELAPSED TIME</span>
          <strong>{formatClock(elapsed)}</strong>
        </article>
      </section>

      <section className="announcements" aria-labelledby="announcements-title">
        <div className="section-heading"><span>02</span><h2 id="announcements-title">HTW SYSTEM ANNOUNCEMENTS</h2></div>
        <div className="announcement-feed">
          {announcements.length === 0 ? (
            <p className="empty-state">NO CURRENT SYSTEM ANNOUNCEMENTS</p>
          ) : announcements.map((item) => (
            <article className="announcement" key={item.id}>
              <div>
                <h3>{item.title}</h3>
                <p>{item.message}</p>
              </div>
              <time>{new Date(item.posted_at).toLocaleString()}</time>
            </article>
          ))}
        </div>
      </section>

      <section className="submissions" aria-label="Final code submissions">
        <CodePanel
          title="CODE"
          label="CODE"
          value={submittedCode}
          disabled={ended}
          onChange={setSubmittedCode}
          onSubmit={() => void submitCode()}
          submitting={submitting}
          button="SUBMIT CODE"
          status={<span className={`shield-status ${state?.star_shield_active ? "active" : ""}`}>STAR SHIELD STATUS: {state?.star_shield_active ? "ACTIVE" : "INACTIVE"}</span>}
        />
      </section>

      {popup && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) dismissPopup();
        }}>
          <section className={`modal ${popup.kind ?? "warning"}`} role="dialog" aria-modal="true" aria-labelledby="popup-title">
            <span className="modal-code">HTW SYSTEM NOTICE</span>
            <h2 id="popup-title">{popup.title}</h2>
            {popup.message && <p>{popup.message}</p>}
            {state?.winner && <strong className="winner-label">WINNING TEAM: {state.winner}</strong>}
            {popup.action === "activate-shield" ? (
              <div className="modal-actions">
                <button type="button" disabled={submitting} onClick={dismissPopup}>CANCEL</button>
                <button type="button" disabled={submitting} onClick={() => void activateShield()}>
                  {submitting ? "ACTIVATING..." : "ACTIVATE STAR SHIELD"}
                </button>
              </div>
            ) : (
              <button type="button" onClick={dismissPopup}>ACKNOWLEDGE</button>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

function CodePanel({ title, label, value, disabled, submitting, onChange, onSubmit, button, status }: {
  title: string; label: string; value: string; disabled: boolean;
  submitting: boolean;
  onChange: (value: string) => void; onSubmit: () => void; button: string;
  status?: React.ReactNode;
}) {
  return (
    <article className="code-panel">
      <h3>{title}</h3>
      {status}
      <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
        <label>
          <span>{label} CODE</span>
          <input value={value} disabled={disabled || submitting} onChange={(event) => onChange(event.target.value)} placeholder="ENTER CODE" autoComplete="off" />
        </label>
        <button type="submit" disabled={disabled || submitting}>{submitting ? "SUBMITTING..." : button}</button>
      </form>
    </article>
  );
}
