import { NextResponse } from "next/server";
import { PUBLIC_LOCATION_LABELS } from "@/utils/game/public-event-config";
import { PUBLIC_EVENT_CONFIG } from "@/utils/game/public-event-config";
import { getGameRuntime } from "@/utils/game/runtime";

export async function GET() {
  try {
    const runtime = await getGameRuntime();
    if (!runtime.board.game_started_at || runtime.gameState === "READY") {
      return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
    }

    const gameEnded = runtime.board.ended_by !== null || runtime.gameState === "COMPLETED";
    if (gameEnded) {
      const { data: clueRows } = await runtime.admin
        .from("released_public_clue_ids")
        .select("clue_code");
      const authorizedClues = new Set((clueRows ?? []).map((row) => row.clue_code));
      const released = PUBLIC_EVENT_CONFIG.filter(
        (event) => event.time * 60 <= runtime.elapsedSeconds && event.time <= 57,
      );
      return NextResponse.json(
        released.map((event) => ({
          event_code: event.id,
          release_minute: event.time,
          title_en: event.publicTitle.zh,
          title_zh: event.publicTitle.zh,
          body_en: event.publicDescription.zh,
          body_zh: event.publicDescription.zh,
          released_at: runtime.board.game_started_at,
          conditional: false,
          officialAnnouncement: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          playerExperience: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          playerActions: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          clueIds:
            event.id === "E13"
              ? event.publicClueIds.filter((clueId) => authorizedClues.has(clueId))
              : event.publicClueIds,
          departments: [],
          locations: event.physicalLocationIds.map((id) => PUBLIC_LOCATION_LABELS[id]),
          statusImpact: { en: "", zh: "" },
          followUp: { en: "", zh: "" },
        })),
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const released = PUBLIC_EVENT_CONFIG.filter(
      (event) => event.time * 60 <= runtime.elapsedSeconds,
    );

    const { data: clueRows } = await runtime.admin
      .from("released_public_clue_ids")
      .select("clue_code");
    const authorizedClues = new Set((clueRows ?? []).map((row) => row.clue_code));

    const result = released
      .filter((event) => event.id !== "E18")
      .map((event) => {
        const clueIds =
          event.id === "E13"
            ? event.publicClueIds.filter((clueId) => authorizedClues.has(clueId))
            : event.publicClueIds;
        return {
          event_code: event.id,
          release_minute: event.time,
          title_en: event.publicTitle.zh,
          title_zh: event.publicTitle.zh,
          body_en: event.publicDescription.zh,
          body_zh: event.publicDescription.zh,
          released_at: runtime.board.game_started_at,
          conditional: false,
          officialAnnouncement: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          playerExperience: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          playerActions: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          clueIds,
          departments: [],
          locations: event.physicalLocationIds.map((id) => PUBLIC_LOCATION_LABELS[id]),
          statusImpact: { en: "", zh: "" },
          followUp: { en: "", zh: "" },
        };
      });

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "公開事件資料暫時無法載入。" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
