"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type MorseState = {
  gameState: string;
  signalAvailable: boolean;
  morseWords: string[][] | null;
};

const MORSE_ALPHABET = [
  ["A", ".-"], ["B", "-..."], ["C", "-.-."], ["D", "-.."], ["E", "."],
  ["F", "..-."], ["G", "--."], ["H", "...."], ["I", ".."], ["J", ".---"],
  ["K", "-.-"], ["L", ".-.."], ["M", "--"], ["N", "-."], ["O", "---"],
  ["P", ".--."], ["Q", "--.-"], ["R", ".-."], ["S", "..."], ["T", "-"],
  ["U", "..-"], ["V", "...-"], ["W", ".--"], ["X", "-..-"], ["Y", "-.--"],
  ["Z", "--.."], ["0", "-----"], ["1", ".----"], ["2", "..---"], ["3", "...--"],
  ["4", "....-"], ["5", "....."], ["6", "-...."], ["7", "--..."], ["8", "---.."],
  ["9", "----."],
] as const;

function transcript(words: string[][]) {
  return words.map((word) => word.join(" ")).join(" / ");
}

export function MorseSignalControls() {
  const [state, setState] = useState<MorseState | null>(null);
  const [slow, setSlow] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const audioContext = useRef<AudioContext | null>(null);
  const playbackTimer = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (playbackTimer.current !== null) {
      window.clearTimeout(playbackTimer.current);
      playbackTimer.current = null;
    }
    const context = audioContext.current;
    audioContext.current = null;
    if (context && context.state !== "closed") void context.close();
    setPlaying(false);
  }, []);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/public-state", { cache: "no-store" });
        if (!response.ok) throw new Error("Signal availability could not be checked.");
        const result = (await response.json()) as MorseState;
        if (active) {
          if (
            (!result.signalAvailable || result.gameState !== "ACTIVE") &&
            (audioContext.current || playbackTimer.current !== null)
          ) {
            stop();
          }
          setState(result);
          setError("");
        }
      } catch {
        if (active) setError("Signal availability is temporarily unavailable.");
      }
    }

    void refresh();
    const timerId = window.setInterval(() => void refresh(), 3000);
    return () => {
      active = false;
      window.clearInterval(timerId);
      stop();
    };
  }, [stop]);

  async function playSignal() {
    const words = state?.morseWords;
    if (!words || !state.signalAvailable || state.gameState !== "ACTIVE") return;
    stop();
    setError("");

    try {
      const context = new window.AudioContext();
      audioContext.current = context;
      await context.resume();
      const unit = slow ? 0.36 : 0.18;
      let cursor = context.currentTime + 0.05;

      words.forEach((word, wordIndex) => {
        word.forEach((letter, letterIndex) => {
          Array.from(letter).forEach((symbol, symbolIndex) => {
            const duration = symbol === "." ? unit : unit * 3;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.frequency.value = 650;
            gain.gain.value = 0.08;
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.start(cursor);
            oscillator.stop(cursor + duration);
            cursor += duration;

            if (symbolIndex < letter.length - 1) cursor += unit;
            else if (letterIndex < word.length - 1) cursor += unit * 3;
            else if (wordIndex < words.length - 1) cursor += unit * 7;
          });
        });
      });

      setPlaying(true);
      playbackTimer.current = window.setTimeout(() => {
        playbackTimer.current = null;
        if (audioContext.current === context) {
          audioContext.current = null;
          void context.close();
        }
        setPlaying(false);
      }, Math.ceil((cursor - context.currentTime) * 1000));
    } catch {
      stop();
      setError("Audio playback is unavailable in this browser.");
    }
  }

  const availableWords = state?.signalAvailable ? state.morseWords : null;
  const canPlay = Boolean(availableWords && state?.gameState === "ACTIVE");

  return (
    <section className="panel morse-signal-controls" aria-label="Morse signal playback">
      <p className="section-label">MORSE-S1 · OPTIONAL AUDIO</p>
      {error && <p className="error-state" role="status">{error}</p>}
      {!availableWords ? (
        <p role="status">Signal is locked until T+12:30.</p>
      ) : (
        <>
          <p>Signal available. Playback starts only when you press a control.</p>
          <div className="morse-playback-actions">
            <button className="primary-action" disabled={!canPlay} onClick={() => void playSignal()} type="button">
              {playing ? "REPLAY SIGNAL" : "PLAY SIGNAL"}
            </button>
            <button
              aria-pressed={slow}
              className="secondary-action"
              onClick={() => setSlow((current) => !current)}
              type="button"
            >
              {slow ? "SLOW · ON" : "SLOW"}
            </button>
            <button className="secondary-action" disabled={!playing} onClick={stop} type="button">
              STOP
            </button>
          </div>
          <p className="morse-transcript" aria-label="Static dot-dash transcript">
            <span>STATIC TRANSCRIPT</span>
            <strong>{transcript(availableWords)}</strong>
          </p>
        </>
      )}
      <details className="morse-alphabet-details">
        <summary>MORSE ALPHABET</summary>
        <dl className="morse-alphabet">
          {MORSE_ALPHABET.map(([character, code]) => (
            <div key={character}>
              <dt>{character}</dt>
              <dd>{code}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
