export const EVENT_RELEASE_MINUTES = {
  E01: 0,
  // The earlier sequence is compressed so the documented late-game anchors fit T+75.
  E02: 4,
  E03: 8,
  E04: 12,
  E05: 16,
  E06: 20,
  E07: 24,
  E08: 28,
  E09: 32,
  E10: 36,
  E11: 40,
  E12: 44,
  E13: 48,
  E14: 52,
  E15: 57,
  E16: 63,
  E17: 69,
  E18: null,
} as const;

export const EVENT_TITLES_EN = {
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
} as const;

export type EventCode = keyof typeof EVENT_RELEASE_MINUTES;

export const EVENT_TIMELINE = (Object.keys(EVENT_RELEASE_MINUTES) as EventCode[]).map(
  (event_code) => ({
    event_code,
    release_minute: EVENT_RELEASE_MINUTES[event_code],
    title_en: EVENT_TITLES_EN[event_code],
  }),
);

export function isEventCode(value: unknown): value is EventCode {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(EVENT_RELEASE_MINUTES, value)
  );
}
