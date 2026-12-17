import { NextResponse } from "next/server";
import { getGameRuntime } from "@/utils/game/runtime";
import { getPlayerAccount } from "@/utils/supabase/player";
import {
  PUBLIC_CORRECTED_CLUE_TEXT,
  PUBLIC_CLUE_INTERPRETATION_LIMITS,
  PUBLIC_CLUE_LOCATION_IDS,
  PUBLIC_LOCATION_LABELS,
  PUBLIC_EVENT_CONFIG,
  PUBLIC_CLUE_IDS,
} from "@/utils/game/public-event-config";

const PUBLIC_CLUE_TITLES: Readonly<Record<string, string>> = {
  C10: "H-001 / EP-MUT-005 Index Reference",
  C24: "C24 Receipt and Star Tag",
  C46: "Mirror Metadata Schema",
  C48: "Neutral Timeline Cross-check",
  C49: "Annual Index Review",
  C50: "Embedded Operative Bulletin",
  C51: "Independent Embedded Credential Bulletin",
  C52: "Sanitized Executive Control Disclosure",
  C53: "V4 Index Restoration Record",
};

export async function GET() {
  const player = await getPlayerAccount();
  if (!player) {
    return NextResponse.json(
      { error: "Authenticated player access is required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const runtime = await getGameRuntime();
    const clueIds = PUBLIC_EVENT_CONFIG.filter(
      (event) =>
        Boolean(runtime.board.game_started_at) &&
        event.visibility === "PUBLIC" &&
        runtime.elapsedSeconds >= event.time * 60,
    ).flatMap((event) => event.publicClueIds)
      .filter((clueId) => PUBLIC_CLUE_IDS.includes(clueId as (typeof PUBLIC_CLUE_IDS)[number]))
      .filter((clueId) => clueId !== "C52");

    if (runtime.elapsedSeconds >= 63 * 60) {
      const { data: disclosure } = await runtime.admin
        .from("c31_release_status")
        .select("status")
        .eq("id", true)
        .eq("game_started_at", runtime.board.game_started_at)
        .maybeSingle();
      if (disclosure?.status === "PUBLICLY RELEASED") {
        clueIds.push("C52");
      }
    }

    const released = [...new Set(clueIds)]
      .sort((left, right) => left.localeCompare(right))
      .map((clueId) => {
        const event = PUBLIC_EVENT_CONFIG.find((entry) =>
          entry.publicClueIds.includes(clueId),
        );
        const releaseMinute = event?.time ?? 0;
        const sourceText =
          PUBLIC_CORRECTED_CLUE_TEXT[
            clueId as keyof typeof PUBLIC_CORRECTED_CLUE_TEXT
          ] ?? null;
        return {
          clueId,
          titleEn: PUBLIC_CLUE_TITLES[clueId] ?? `Public Evidence ${clueId}`,
          titleZh: PUBLIC_CLUE_TITLES[clueId] ?? `公開證物 ${clueId}`,
          eventId: event?.id ?? null,
          releaseState: "released",
          sourceText,
          contentEn: sourceText,
          contentZh: sourceText,
          sourceTextAvailable: sourceText !== null,
          whyItMatters:
            clueId === "C46"
              ? "Provides the metadata schema; C37/C38 must validate its mirror checksum before this record is trusted."
              : clueId === "C49"
                ? "Provides the annual index rule used in the structured reference."
                : sourceText
                  ? "Use this record only within its stated interpretation limit."
                  : null,
          interpretationLimit:
            PUBLIC_CLUE_INTERPRETATION_LIMITS[clueId] ??
            (sourceText === null
              ? "The approved V3 interpretation limit is not present in this repository."
              : null),
          relatedClueIds:
            clueId === "C46"
              ? ["C37", "C38"]
              : [],
          releasedAt: runtime.board.game_started_at
            ? new Date(
                new Date(runtime.board.game_started_at).getTime() +
                  releaseMinute * 60 * 1000,
              ).toISOString()
            : new Date(0).toISOString(),
          releaseMinute,
          displayLocation:
            PUBLIC_CLUE_LOCATION_IDS[clueId]
              ? PUBLIC_LOCATION_LABELS[PUBLIC_CLUE_LOCATION_IDS[clueId]]
              : "Location not configured",
        };
      });

    return NextResponse.json(released, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Public evidence could not be loaded." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
