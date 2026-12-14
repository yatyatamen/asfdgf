import { NextResponse } from "next/server";
import { PUBLIC_EVENT_CONFIG } from "@/utils/game/public-event-config";
import {
  FINAL_CODE_RELEASE_SECONDS,
  MORSE_SIGNAL_RELEASE_SECONDS,
  MORSE_TEXT_FALLBACK_SECONDS,
  GAME_DURATION_SECONDS,
  getGameRuntime,
} from "@/utils/game/runtime";

export async function GET() {
  try {
    const runtime = await getGameRuntime();
    const gameEnded = runtime.board.ended_by !== null || runtime.gameState === "COMPLETED";
    const starSquadWon = runtime.board.ended_by === "STAR_SQUAD";
    const insidersWon = runtime.board.ended_by === "HTW_INSIDERS";
    const noOneWon = runtime.board.ended_by === "NO_ONE";

    const released = PUBLIC_EVENT_CONFIG.filter((event) =>
      runtime.elapsedSeconds >= event.time * 60 &&
      (!gameEnded || event.time <= 57),
    );
    const latest = released.at(-1) ?? null;

    const safeStatus = (value: unknown) =>
      typeof value === "string" ? value : null;

    return NextResponse.json(
      {
        statuses: {
          cityStability: safeStatus(runtime.board.city_stability),
          infectionIndex: safeStatus(runtime.board.infection_index),
          powerGrid: safeStatus(runtime.board.power_grid),
          networkIntegrity: safeStatus(runtime.board.network_integrity),
          publicTrust: safeStatus(runtime.board.public_trust),
          radiationIndex: safeStatus(runtime.board.radiation_index),
        },
        gameState: runtime.gameState,
        gameStatus: runtime.board.game_status,
        gameStartedAt: runtime.board.game_started_at,
        operationStatus: {
          en: runtime.gameState === "READY" ? "NOT STARTED" : "PLAYING",
          zh: runtime.gameState === "READY" ? "尚未開始" : "遊戲進行中",
        },
        currentEventCode: latest?.id ?? null,
        latestAnnouncement: latest
          ? {
              titleEn: latest.publicTitle.zh,
              titleZh: latest.publicTitle.zh,
              bodyEn: latest.publicDescription.zh,
              bodyZh: latest.publicDescription.zh,
              releaseMinute: latest.time,
            }
          : null,
        timer: {
          running: runtime.running,
          elapsedSeconds: runtime.elapsedSeconds,
          remainingSeconds:
            runtime.gameState === "READY"
              ? GAME_DURATION_SECONDS
              : runtime.remainingSeconds,
        },
        starShieldActivated: Boolean(runtime.board.star_shield_activated),
        investigationContinues:
          Boolean(runtime.board.star_shield_activated) &&
          !gameEnded,
        finalCodeOpen:
          !gameEnded &&
          runtime.elapsedSeconds >= FINAL_CODE_RELEASE_SECONDS &&
          runtime.elapsedSeconds < GAME_DURATION_SECONDS,
        morseWarning:
          runtime.elapsedSeconds >= MORSE_SIGNAL_RELEASE_SECONDS - 30,
        signalAvailable:
          runtime.elapsedSeconds >= MORSE_SIGNAL_RELEASE_SECONDS,
        morseSignalStartSeconds: MORSE_SIGNAL_RELEASE_SECONDS,
        morseControlWarning: false,
        morseTextFallbackAvailable:
          runtime.elapsedSeconds >= MORSE_TEXT_FALLBACK_SECONDS,
        warningLightEnabled: false,
        warningLightTriggeredAt: null,
        ending: starSquadWon
          ? {
              titleEn: "AUTHORIZATION ACCEPTED",
              titleZh: "H-001 RECOVERY COMPLETE",
              result: "STAR SQUAD SUCCESS",
              bodyEn: "STAR SQUAD SUCCESS",
              bodyZh: "The original H-001 index has been authenticated. The independent recovery protocol is now authorized. HTW Executive Control has lost the ability to quietly replace the surviving record.",
            }
          : insidersWon
            ? {
                titleEn: "EXECUTIVE AUTHORIZATION ACCEPTED",
                titleZh: "H-001 RETAINED",
                result: "HTW / INSIDERS WIN",
                bodyEn: "HTW / INSIDERS WIN",
                bodyZh: "The executive custody order has been accepted before the independent recovery authorization. HTW keeps control of the surviving H-001 index.",
              }
            : noOneWon
              ? {
                  titleEn: "RECOVERY NOT COMPLETED",
                  titleZh: "NO AUTHORIZATION ACCEPTED",
                  result: "NO ONE WINS",
                  bodyEn: "NO ONE WINS",
                  bodyZh: "Neither side completed its authorization before the deadline. The future of the surviving records remains unresolved.",
                }
              : null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "公開狀態暫時無法載入。" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
