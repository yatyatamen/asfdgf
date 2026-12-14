"use client";

import { useEffect, useState } from "react";
import type { GameState } from "@/utils/game/constants";

const signalWords = [
  ["-", "....", "."],
  ["...", "-", ".-", ".-."],
  ["..", "..."],
  [".-"],
  ["-.-", ".", "-.--"],
];

type Pulse = { duration: number; gap: number };

function getPulses(): Pulse[] {
  const pulses: Pulse[] = [];

  signalWords.forEach((word, wordIndex) => {
    word.forEach((letter, letterIndex) => {
      Array.from(letter).forEach((symbol, symbolIndex) => {
        const lastSymbol = symbolIndex === letter.length - 1;
        const lastLetter = letterIndex === word.length - 1;
        const lastWord = wordIndex === signalWords.length - 1;
        pulses.push({
          duration: symbol === "." ? 500 : 1500,
          gap: !lastSymbol ? 500 : lastLetter ? (lastWord ? 0 : 3500) : 1500,
        });
      });
    });
  });

  return pulses;
}

const pulses = getPulses();

export function RedIndicator({
  gameState,
  morseWarning,
  signalAvailable,
  textFallbackAvailable,
  showPendingMessage = true,
}: {
  gameState: GameState;
  morseWarning: boolean;
  signalAvailable: boolean;
  textFallbackAvailable: boolean;
  showPendingMessage?: boolean;
}) {
  const [lightOn, setLightOn] = useState(false);
  const released = signalAvailable;
  const canPlay = signalAvailable && gameState === "ACTIVE";

  useEffect(() => {
    if (!canPlay || !released) return;

    let active = true;
    let timeout: number | undefined;
    function wait(duration: number) {
      return new Promise<void>((resolve) => {
        timeout = window.setTimeout(resolve, duration);
      });
    }

    async function playContinuously() {
      while (active) {
        for (const pulse of pulses) {
          if (!active) return;
          setLightOn(true);
          await wait(pulse.duration);
          if (!active) return;
          setLightOn(false);
          if (pulse.gap > 0) await wait(pulse.gap);
        }
      }
    }

    void playContinuously();
    return () => {
      active = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
      setLightOn(false);
    };
  }, [canPlay, released]);

  return (
    <div className="signal-display" aria-label="Signal indicator">
      {showPendingMessage && morseWarning && !released && (
        <p className="panel-copy" role="status">MORSE-S1 signal pending.</p>
      )}
      <div className="signal-light-row">
        <span
          aria-hidden="true"
          className={`signal-light h-3 w-3 rounded-full bg-red-600 ${
            lightOn && canPlay
              ? "is-lit shadow-[0_0_10px_3px_rgba(220,38,38,0.65)]"
              : "opacity-40"
          }`}
        />
      </div>
      {textFallbackAvailable && (
        <p className="panel-copy mt-3" aria-label="Morse sequence in static text; not decoded">
        </p>
      )}
    </div>
  );
}
