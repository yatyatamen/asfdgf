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
  releaseMinute: number;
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
  (Object.keys(EVENT_TITLES_EN) as EventCode[]).map(
    (id) => {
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
        followUp: {
          en: "Continue reviewing the evidence released so far.",
          zh: "請繼續檢視目前已公開的證據。",
        },
      };
      return [id, entry];
    },
  ),
) as Record<EventCode, PublicEventGuideEntry>;
