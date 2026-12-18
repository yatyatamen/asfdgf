"use client";

import { useEffect, useState } from "react";

export default function SecurePage() {
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [password, setPassword] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmStart, setConfirmStart] = useState(false);
  const [setupNotice, setSetupNotice] = useState("Checking database connection...");

  useEffect(() => {
    void fetch("/api/evergreen/auth", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        setAuthenticated(Boolean(data.authenticated));
        setAuthChecked(true);
        if (!data.staffConfigured) {
          setSetupNotice("Configure STAFF_PASSWORD and a random 32-byte STAFF_SESSION_SECRET on the server to enable Guardian login.");
        } else if (data.databaseStatus === "configuration_required") {
          setSetupNotice("Supabase is not linked. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local, then restart the app.");
        } else if (data.databaseStatus === "migration_required") {
          setSetupNotice("Supabase is reachable, but Evergreen tables are missing. Apply the Evergreen migration in the Supabase SQL Editor.");
        } else if (data.databaseStatus === "unavailable") {
          setSetupNotice("Supabase credentials are present, but the database could not be reached. Check the URL, service-role key, and project status.");
        } else {
          setSetupNotice("SUPABASE DATABASE CONNECTED.");
        }
      })
      .catch(() => {
        setAuthenticated(false);
        setAuthChecked(true);
        setSetupNotice("Could not check server configuration.");
      });
  }, []);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setNotice("");
    const response = await fetch("/api/evergreen/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (response.ok) {
      setAuthenticated(true);
      setPassword("");
    } else {
      const data = await response.json().catch(() => ({}));
      setNotice(data.error || "LOGIN FAILED.");
    }
  }

  async function logout() {
    const response = await fetch("/api/evergreen/auth", { method: "DELETE" });
    if (response.ok) {
      setAuthenticated(false);
      setNotice("");
    } else {
      setNotice("LOGOUT FAILED.");
    }
  }

  async function startGame() {
    setConfirmStart(false);
    setNotice("");
    const response = await fetch("/api/evergreen/start", { method: "POST" });
    const data = await response.json();
    setNotice(response.ok ? "NEW ROUND STARTED. GAME STATE AND ANNOUNCEMENTS RESET." : data.error || "UNABLE TO START GAME.");
  }

  async function postAnnouncement(event: React.FormEvent) {
    event.preventDefault();
    setNotice("");
    const response = await fetch("/api/evergreen/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, message }),
    });
    const data = await response.json();
    if (response.ok) {
      setTitle("");
      setMessage("");
      setNotice("ANNOUNCEMENT PUBLISHED.");
    } else {
      setNotice(data.error || "UNABLE TO PUBLISH ANNOUNCEMENT.");
    }
  }

  return (
    <main className="secure-page">
      <header className="secure-header">
        <div className="brand-block">
          <span className="brand-mark">HTW</span>
          <div><p>PROJECT EVERGREEN</p><span>GUARDIAN SECURE ACCESS</span></div>
        </div>
      </header>

      {!authChecked ? (
        <section className="staff-login">
          <p className="secure-notice">CHECKING STAFF SESSION...</p>
        </section>
      ) : !authenticated ? (
        <section className="staff-login">
          <span className="modal-code">RESTRICTED SYSTEM</span>
          <h1>HTW STAFF ACCESS</h1>
          <form onSubmit={login}>
            <label>
              <span>PASSWORD</span>
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
            </label>
            <button type="submit">LOGIN</button>
          </form>
          {notice && <p className="secure-notice">{notice}</p>}
          <p className="secure-notice">{setupNotice}</p>
        </section>
      ) : (
        <div className="secure-controls">
          <button type="button" className="logout-button" onClick={() => void logout()}>LOG OUT</button>
          <section className="secure-panel">
            <span className="modal-code">GAME CONTROL</span>
            <h2>START PROJECT EVERGREEN</h2>
            <button type="button" className="start-button" onClick={() => setConfirmStart(true)}>START GAME</button>
          </section>

          <section className="secure-panel">
            <span className="modal-code">PUBLIC COMMUNICATION</span>
            <h2>POST ANNOUNCEMENT</h2>
            <form onSubmit={postAnnouncement}>
              <label><span>ANNOUNCEMENT TITLE</span><input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} /></label>
              <label><span>ANNOUNCEMENT MESSAGE</span><textarea value={message} maxLength={2000} onChange={(event) => setMessage(event.target.value)} /></label>
              <button type="submit">POST ANNOUNCEMENT</button>
            </form>
          </section>

          {notice && <p className="secure-notice active">{notice}</p>}
        </div>
      )}

      {confirmStart && (
        <div className="modal-backdrop">
          <section className="modal warning" role="dialog" aria-modal="true">
            <span className="modal-code">CONFIRM COMMAND</span>
            <h2>ARE YOU SURE YOU WANT TO START THE GAME?</h2>
            <div className="modal-actions">
              <button type="button" onClick={() => setConfirmStart(false)}>CANCEL</button>
              <button type="button" onClick={() => void startGame()}>CONFIRM START</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
