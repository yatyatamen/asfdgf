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
  E01: "Emergency Deployment",
  E02: "Christmas Blackout",
  E03: "Missing File",
  E04: "Unknown Signal",
  E05: "Medical Warning",
  E06: "First Lie",
  E07: "Locked Network",
  E08: "Silent Witness",
  E09: "Christmas Recording",
  E10: "Internal Investigation",
  E11: "Grinch Protocol",
  E12: "Emergency Lockdown",
  E13: "Last Authorization",
  E14: "Kevin's Final Order",
  E15: "Operation H-001",
  E16: "Final Betrayal",
  E17: "Final Decision",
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
