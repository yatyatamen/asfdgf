import "server-only";

import {
  EVENT_TITLES_EN,
  type EventCode,
} from "@/utils/game/event-schedule";
import {
  PUBLIC_EVENT_BY_ID,
  PUBLIC_LOCATION_LABELS,
  type PublicLocationId,
} from "@/utils/game/public-event-config";

export type BilingualText = { en: string; zh: string };

export type PublicEventGuideEntry = {
  releaseMinute: number | null;
  titleEn: string;
  titleZh: string;
  announcement: BilingualText;
  playerExperience: BilingualText;
  playerActions: BilingualText;
  clueIds: string[];
  departments: string[];
  locations: string[];
  statusImpact: BilingualText;
  followUp: BilingualText;
};

function locationLabels(ids: readonly PublicLocationId[]): string[] {
  return ids.map((id) => PUBLIC_LOCATION_LABELS[id]);
}

export const PUBLIC_EVENT_GUIDE = Object.fromEntries(
  (["E01", "E02", "E03", "E04", "E05", "E06", "E07", "E08", "E09", "E10", "E11", "E12", "E13", "E14", "E15", "E16", "E17", "E18"] as const).map(
    (id) => {
      if (id === "E18") {
        const entry: PublicEventGuideEntry = {
          releaseMinute: null,
          titleEn: EVENT_TITLES_EN.E18,
          titleZh: "遊戲結束及賽後揭示",
          announcement: {
            en: "The operation is complete. The final reveal is now available.",
            zh: "行動已經完成，賽後揭示現已公開。",
          },
          playerExperience: {
            en: "The investigation has reached its conclusion.",
            zh: "調查已經進入結局。",
          },
          playerActions: {
            en: "Review the final findings and discuss the outcome with your team.",
            zh: "請查看最終調查結果，並與隊員討論事件結局。",
          },
          clueIds: [],
          departments: [],
          locations: [],
          statusImpact: { en: "", zh: "" },
          followUp: {
            en: "Thank you for taking part in Project Evergreen.",
            zh: "感謝參與 Project Evergreen。",
          },
        };
        return [id, entry];
      }
      const event = PUBLIC_EVENT_BY_ID[id];
      const entry: PublicEventGuideEntry = {
        releaseMinute: event.time,
        titleEn: EVENT_TITLES_EN[id],
        titleZh: event.publicTitle.zh,
        announcement: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
        playerExperience: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
        playerActions: { en: event.publicDescription.zh, zh: event.publicDescription.zh },
        clueIds: [...event.publicClueIds],
        departments: [],
        locations: locationLabels(event.physicalLocationIds),
        statusImpact: { en: "", zh: "" },
        followUp: { en: "", zh: "" },
      };
      return [id, entry];
    },
  ),
) as Record<EventCode, PublicEventGuideEntry>;
