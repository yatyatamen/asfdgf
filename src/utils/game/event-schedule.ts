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
  E18: 75,
} as const;

export const EVENT_TITLES_EN = {
  E01: "Emergency Deployment",
  E02: "Christmas Blackout",
  E03: "Missing File",
  E04: "Unknown Signal",
  E05: "Medical Warning",
  E06: "Inconsistent Records",
  E07: "Access Review",
  E08: "Witness and Security Records",
  E09: "Timeline and Research Memos",
  E10: "Systems and Mirror Checksum",
  E11: "GRINCH Policy",
  E12: "Ivan's Letter and Simulated Status Notice",
  E13: "Index Records Released",
  E14: "Private Incident Delivery",
  E15: "Final Recovery Terminal Opens",
  E16: "Terminal Integrity Reminder",
  E17: "Final Access Status",
  E18: "Post-Game Reveal",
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
