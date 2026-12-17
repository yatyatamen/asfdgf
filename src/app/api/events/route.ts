import { NextResponse } from "next/server";
import { PUBLIC_LOCATION_LABELS } from "@/utils/game/public-event-config";
import { PUBLIC_EVENT_CONFIG } from "@/utils/game/public-event-config";
import { getGameRuntime } from "@/utils/game/runtime";
import { EVENT_TITLES_EN } from "@/utils/game/event-schedule";

export async function GET() {
  try {
    const runtime = await getGameRuntime();
    if (!runtime.board.game_started_at || runtime.gameState === "READY") {
      return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
    }

    const released = PUBLIC_EVENT_CONFIG.filter(
      (event) =>
        event.visibility === "PUBLIC" &&
        event.time * 60 <= runtime.elapsedSeconds,
    );

    let c52Released = false;
    if (runtime.elapsedSeconds >= 63 * 60 && runtime.board.game_started_at) {
      const { data: disclosure } = await runtime.admin
        .from("c31_release_status")
        .select("status")
        .eq("id", true)
        .eq("game_started_at", runtime.board.game_started_at)
        .maybeSingle();
      c52Released = disclosure?.status === "PUBLICLY RELEASED";
    }

    const result = released.map((event) => ({
          event_code: event.id,
          release_minute: event.time,
          title_en: event.id === "E16" && c52Released
            ? "SANITIZED EXECUTIVE RECORD NOTICE"
            : EVENT_TITLES_EN[event.id],
          title_zh: event.id === "E16" && c52Released
            ? "行政紀錄經核實披露"
            : event.publicTitle.zh,
          body_en: event.id === "E16" && c52Released
            ? "C52: A separate, redacted record has been approved for public review. Recipient, routing, credentials, identities and secret metadata are withheld."
            : event.publicDescription.zh,
          body_zh: event.id === "E16" && c52Released
            ? "C52：一份經核准的獨立經修訂紀錄現可供公開審閱。收件人、路由、憑證、身份及秘密元資料均已保留不公開。"
            : event.publicDescription.zh,
          released_at: runtime.board.game_started_at
            ? new Date(
                new Date(runtime.board.game_started_at).getTime() +
                  event.time * 60_000,
              ).toISOString()
            : null,
          conditional: false,
          officialAnnouncement: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          playerExperience: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          playerActions: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
          clueIds:
            event.id === "E16"
              ? c52Released
                ? ["C52"]
                : []
              : [...event.publicClueIds],
          departments: [],
          locations: event.physicalLocationIds.map((id) => PUBLIC_LOCATION_LABELS[id]),
          statusImpact: { en: "", zh: "" },
          followUp: { en: "", zh: "" },
        }));

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "公開事件資料暫時無法載入。" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
