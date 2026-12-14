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
    const p12Succeeded = runtime.board.p12_status === "SUCCESS";

    const released = PUBLIC_EVENT_CONFIG.filter((event) =>
      runtime.elapsedSeconds >= event.time * 60 &&
      (!p12Succeeded || event.time <= 57),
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
        finalCodeOpen:
          !p12Succeeded &&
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
        ending: p12Succeeded
          ? {
              titleEn: "GOOD TEAM WINS",
              titleZh: "GOOD TEAM WINS",
              bodyEn: "The valid P12 authorization ended the game.",
              bodyZh: "有效的 P12 授權已立即結束遊戲。",
            }
          : runtime.elapsedSeconds >= GAME_DURATION_SECONDS
            ? {
                titleEn: "GAME ENDED",
                titleZh: "遊戲結束",
                bodyEn: "The 75-minute game ended.",
                bodyZh: "75 分鐘遊戲已結束。",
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
