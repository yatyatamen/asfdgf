import "server-only";

import type { EventCode } from "@/utils/game/event-schedule";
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

const titleEn: Record<EventCode, string> = {
  E01: "緊急部署",
  E02: "聖誕停電事件",
  E03: "檔案失蹤",
  E04: "神秘訊號",
  E05: "醫療警示",
  E06: "第一個謊言",
  E07: "網絡鎖定",
  E08: "沉默證人",
  E09: "聖誕錄音",
  E10: "內部調查",
  E11: "GRINCH 系統協定",
  E12: "緊急封鎖（模擬）",
  E13: "最後授權",
  E14: "Ivan 的最後來信",
  E15: "H-001 行動",
  E16: "終端完整性警告",
  E17: "最後存取時限",
  E18: "Ending and Post-Game Reveal",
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
          titleEn: titleEn.E18,
          titleZh: "遊戲結束及賽後揭示",
          announcement: { en: "", zh: "" },
          playerExperience: { en: "", zh: "" },
          playerActions: { en: "", zh: "" },
          clueIds: [],
          departments: [],
          locations: [],
          statusImpact: { en: "", zh: "" },
          followUp: { en: "", zh: "" },
        };
        return [id, entry];
      }
      const event = PUBLIC_EVENT_BY_ID[id];
      const entry: PublicEventGuideEntry = {
        releaseMinute: event.time,
        titleEn: titleEn[id],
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
