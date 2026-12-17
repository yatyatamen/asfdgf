import "server-only";

import type { EventCode } from "@/utils/game/event-schedule";
import { PUBLIC_EVENT_GUIDE, type BilingualText } from "@/utils/game/public-event-guide";

export type StaffEventGuideEntry = {
  guardianAction: BilingualText;
  setup: string[];
  statusChanges: string[];
  expectedOutcome: string;
  followUpConnections: string[];
  contingency: string;
};

const noStatusChange = "No status-variable change is specified in the event guide.";
const basicContingency =
  "If the website fails, use the printed event and paper status values; continue the physical game. Event-specific recovery beyond this is NOT SPECIFIED.";

export const STAFF_EVENT_GUIDE: Record<EventCode, StaffEventGuideEntry> = {
  E01: {
    guardianAction: {
      en: "Release physical C08; introduce the basic case background; show the timer and E01 on the public Status Board.",
      zh: "開放實體 C08；介紹案件基本背景；公開 Status Board 顯示計時及 E01。",
    },
    setup: ["C08: 3 copies; Command Centre / Public Notice Board."],
    statusChanges: [noStatusChange],
    expectedOutcome: "E01 is displayed and C08 is physically available. A more specific player conclusion is NOT SPECIFIED.",
    followUpConnections: ["Research timeline / Human impact: C08 is a documented starting source."],
    contingency: basicContingency,
  },
  E02: {
    guardianAction: {
      en: "Set the simulated Power Grid display to 45; release C01 and C04. Never turn off real lights.",
      zh: "將模擬 Power Grid 顯示設為 45；開放 C01、C04。不可熄滅真實燈光。",
    },
    setup: [
      "C01: 3 copies; Open Area — Historical Evidence Board.",
      "C04: 3 copies; R&D / Research Board.",
      "Do not operate real lights, power or network equipment.",
    ],
    statusChanges: ["Power Grid is set to 45 (documented). No other status change is specified."],
    expectedOutcome: "C01 and C04 are released and the fictional board reflects Power Grid 45. Further outcome is NOT SPECIFIED.",
    followUpConnections: ["Research timeline: C04 is compared with C08, C39, C40, C41, C29, C27 and C46."],
    contingency: basicContingency,
  },
  E03: {
    guardianAction: {
      en: "Release C02, C13 and C33.",
      zh: "開放 C02、C13、C33。",
    },
    setup: [
      "C02: 2 copies; R&D / Archive table (Room 215 or another approved table).",
      "C13: 2 copies; R&D / Personnel Archive.",
      "C33: 2 copies; Infrastructure / Dispatch Records.",
      "Use only approved tables; never place clues on the Bridge, stairs, exits or restricted areas.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "C02, C13 and C33 are physically available. A unique conclusion about who took a file is NOT SPECIFIED.",
    followUpConnections: ["Ivan & Original Paper: C02, C13 and C33 support the custody investigation."],
    contingency: basicContingency,
  },
  E04: {
    guardianAction: {
      en: "Release C34; show the MORSE notice at T+12:00 and begin the signal at T+12:30. The timing follows the server-authoritative game clock.",
      zh: "開放 C34；於 T+12:00 顯示 MORSE 通知，並於 T+12:30 開始訊號。時間以伺服器權威遊戲計時為準。",
    },
    setup: [
      "C34: 3 copies; Open Area / Fictional Incident Map display.",
      "Do not announce a preview or identify the signal. Show the notice at T+12:00 and begin the sequence at T+12:30. Do not reveal a decoded phrase.",
      "If the website fails, use the approved static printed MORSE sequence. Do not state the decoded phrase.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "C34 is released and MORSE-S1 becomes available at its scheduled time. MORSE is optional and does not unlock an ending.",
    followUpConnections: ["H-001 & Christmas Star: MORSE-S1 is considered with C05, C35, C36, C18, C23, C30, C10 and C24."],
    contingency: "Use the static printed MORSE sequence if the website fails. Never reveal the decoded phrase; otherwise use printed event and paper status values.",
  },
  E05: {
    guardianAction: {
      en: "Release C03, C05, C35 and C47. Do not change status values automatically.",
      zh: "開放 C03、C05、C35 及 C47。不要自動改變狀態值。",
    },
    setup: [
      "C03: 3 copies; Cyber Control table.",
      "C05: 3 copies; Infrastructure Relay table, not the Bridge.",
      "C35: 3 sets of tiles; Infrastructure Relay table, not the Bridge.",
      "C47: 3 copies plus 1 sealed replacement; release at T+16.",
    ],
    statusChanges: [
      "No automatic status value change is configured.",
      "Do not infer a real medical alert or apply an undocumented numerical change.",
    ],
    expectedOutcome: "C03, C05 and C35 are physically available. No specific status value or player conclusion is specified.",
    followUpConnections: ["Research timeline / H-001 & Christmas Star: C05 and C35 relate to the later MORSE and H-001 investigation."],
    contingency: basicContingency,
  },
  E06: {
    guardianAction: {
      en: "Release C06, C19, C36, C42 and C45.",
      zh: "開放 C06、C19、C36、C42、C45。",
    },
    setup: [
      "C06: 2 copies; Security / Logistics Evidence table.",
      "C19: 3 copies; Community / Finance Evidence table.",
      "C36: 2 copies; Cyber / Legacy Network Directory.",
      "C42: 3 copies; Community / Patient Feedback board.",
      "C45: 2 copies; Public Affairs / Press Archive.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "The five physical clues are released. Players should record evidence-based differences; a theft conclusion is not specified.",
    followUpConnections: [
      "Research timeline: C45 is compared with C04, C08, C39, C40, C41, C29, C27 and C46.",
      "Red Evidence Box and Human Impact: C06, C19, C42 and C45 occur in the documented evidence chains.",
    ],
    contingency: basicContingency,
  },
  E07: {
    guardianAction: {
      en: "Release C09, C20 and C22; reduce the simulated Network Integrity value.",
      zh: "開放 C09、C20、C22；降低模擬 Network Integrity 數值。",
    },
    setup: [
      "C09: 2 copies; Security / Access Records table.",
      "C20: 2 copies; Community / Finance Evidence table.",
      "C22: 2 copies; Security / Credential Records table.",
      "Do not interact with real network equipment.",
    ],
    statusChanges: [
      "Reduce Network Integrity; the amount and resulting value are NOT SPECIFIED.",
      "Do not invent a threshold or automatic event consequence.",
    ],
    expectedOutcome: "The three physical clues are released and the simulated Network Integrity display is reduced by a Guardian-configured amount.",
    followUpConnections: ["GRINCH System: later compare C12/C26, C27, C29 and C46; do not infer the T+30 operator from later changes."],
    contingency: basicContingency,
  },
  E08: {
    guardianAction: {
      en: "Release C07, C15, C21 and C44.",
      zh: "開放 C07、C15、C21、C44。",
    },
    setup: [
      "C07: 2 copies; Security / Witness Records table.",
      "C15: 2 copies; Security / Personnel Records.",
      "C21: 3 copies; Security / Camera Records table.",
      "C44: 2 copies; Security / Delegated Credential table.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "The four physical records are released. Distinguish direct observations from gaps; a carrier identity is NOT SPECIFIED.",
    followUpConnections: ["Red Evidence Box / Chain of Custody: compare C06, C07, C21, C03, C22, C44, C33, C43, C14, C15 and C24."],
    contingency: basicContingency,
  },
  E09: {
    guardianAction: {
      en: "Release C14, C29, C39, C40, C41 and C50.",
      zh: "開放 C14、C29、C39、C40、C41、C50。",
    },
    setup: [
      "C14: 2 copies; Executive Operations / Calendar file.",
      "C29: 2 copies; Cyber / Document Integrity table.",
      "C39: 2 copies; R&D / Original Memo Archive.",
      "C40: 2 copies; Public Affairs / Memo Archive.",
      "C41: 2 copies; Executive / Memo C document tray.",
      "C50: Public bulletin: at least one embedded operative is among the Star Squad assignments; do not name an identity or department.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "The five memos and C50 bulletin are publicly available. C50 does not identify anyone or direct any physical action.",
    followUpConnections: [
      "Research timeline: compare C39, C40, C41 and C29 with earlier and later records.",
      "Red Evidence Box and GRINCH System: C14 and C29 are documented supporting records.",
    ],
    contingency: basicContingency,
  },
  E10: {
    guardianAction: {
      en: "Release C17, C23, C37 and C38.",
      zh: "開放 C17、C23、C37、C38。",
    },
    setup: [
      "C17: 2 copies; Infrastructure / Maintenance Records.",
      "C23: 2 copies; Quiet Exchange / Personal Archive.",
      "C37 and C38: 2 copies each; Infrastructure / Simulation Board.",
      "No real venue equipment needs to be operated.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "The four records are released; no unique interpretation of Ivan’s motivation is specified.",
    followUpConnections: ["Ivan & Original Paper, H-001 & Christmas Star, and Human Impact: C23 is included in the documented connections."],
    contingency: basicContingency,
  },
  E11: {
    guardianAction: {
      en: "Release C11, C12, C16, C18, C25, C26, C27, C28, C30, C43 and C46.",
      zh: "開放 C11、C12、C16、C18、C25、C26、C27、C28、C30、C43、C46。",
    },
    setup: [
      "C11: 2 copies; Cyber Secure Archive feed.",
      "C12: 2 copies; Cyber / GRINCH Archive table.",
      "C16: 2 copies; HR Archive / Quiet Exchange table.",
      "C18: 2 copies; Quiet Exchange / Audio Transcript station.",
      "C25: 2 copies; R&D / Historical Event Archive.",
      "C26: 2 copies; Cyber / GRINCH Archive table.",
      "C27: 3 copies; Cyber / GRINCH Modified Policy table.",
      "C28: 2 copies; Quiet Exchange / Recovered Email tray.",
      "C30: 2 copies; Audio / Transcript archive station.",
      "C43: 2 copies; R&D / Paper Archive Checkout ledger.",
      "C46: 2 copies; Cyber / Recovery Mirror table.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "All eleven physical clues are available. Keep the two 23:47 dates separate; later modification time does not identify an earlier operator.",
    followUpConnections: [
      "GRINCH System: compare C12/C26, C27, C29 and C46.",
      "Research timeline, Red Evidence Box and Ivan & Original Paper: C43 and related records appear in the documented chains.",
    ],
    contingency: basicContingency,
  },
  E12: {
    guardianAction: {
      en: "At T+44 release C32 and show the simulated status warning. It is not a real lockdown and must not restrict movement.",
      zh: "於 T+44 開放 C32 並顯示模擬狀態警告。這不是真實封鎖，不可限制任何人的行動。",
    },
    setup: [
      "C32: deliver Ivan's Letter at its approved display location.",
      "Display a simulated status warning only; do not lock doors, block routes or restrict movement.",
    ],
    statusChanges: ["Simulated warning only. No physical lockdown or movement restriction."],
    expectedOutcome: "C32 and the simulated status warning are released at T+44.",
    followUpConnections: ["C32 contributes to the MIRROR RESTORE policy reconstruction."],
    contingency: basicContingency,
  },
  E13: {
    guardianAction: {
      en: "At T+48 release C10, C48, C49 and C53, and enable the neutral MIRROR RESTORE control for eligible authenticated non-Insider players.",
      zh: "於 T+48 開放 C10、C48、C49、C53，並為符合資格的已驗證非內部玩家開放中性的 MIRROR RESTORE 控制。",
    },
    setup: [
      "Release C10, C48, C49 and C53 to all departments at the same scheduled time.",
      "Use MIRROR RESTORE as the only public label; do not reveal the defensive effect.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "All four public records are accessible to every department and MIRROR RESTORE is available from T+48.",
    followUpConnections: ["Use only the corrected public source records and their approved interpretation limits."],
    contingency: basicContingency,
  },
  E14: {
    guardianAction: {
      en: "At T+52 publish C51 publicly and privately deliver a separate C31 copy to X1 and X2; X2 has 90 seconds to choose STAY, DEFECT or NEUTRAL.",
      zh: "於 T+52 公開發布 C51，並私下向 X1、X2 各交付一份 C31 副本；X2 有 90 秒選擇 STAY、DEFECT 或 NEUTRAL。",
    },
    setup: [
      "Prepare and privately deliver one separate C31 copy to X1 and one to X2.",
      "C51 bulletin: a second independent embedded credential is confirmed; do not name an identity or department.",
      "Deliver the incident-selection puzzle only to X2.",
      "Confirm the actual X2 handoff; the server records the 90-second decision deadline.",
      "Never expose either identity, the choice or C31 through public state or event feeds.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "STAY enables X12 from T+57 unless MIRROR RESTORE is active. DEFECT disables X12 and cancels SYSTEM HOLD. NEUTRAL or no response disables X12; SYSTEM HOLD remains available to X1 unless MIRROR RESTORE is active.",
    followUpConnections: ["The public board may show effects only; do not publish actor identity or X2's choice."],
    contingency: "If the website fails, G3 retains the private paper delivery and choice record. Never publish C31 or actor identities.",
  },
  E15: {
    guardianAction: {
      en: "At T+57 release C24, open P12, and open X12 only if X2 chose STAY and MIRROR RESTORE is inactive.",
      zh: "於 T+57 開放 C24 及 P12；只有 X2 選擇 STAY 且 MIRROR RESTORE 未啟動時才開放 X12。",
    },
    setup: [
      "C24 public front label: EVG-04 only. Its reverse and receipt must not expose H0011218.",
      "P12 accepts only authenticated non-Insider players; X12 accepts only X1 or X2 after the valid STAY branch.",
      "A valid P12 or X12 immediately ends the game, snapshots the winner and stops the server timer.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "A successful P12 or X12 ends play immediately. Do not run a report, vote, preservation checklist or post-code task.",
    followUpConnections: ["MIRROR RESTORE remains a separate input and never awards a win."],
    contingency: "If the website fails, do not accept a code result outside the transactional terminal. Notify G2; outage recovery is NOT SPECIFIED.",
  },
  E16: {
    guardianAction: {
      en: "At T+63 publish C52 only if all disclosure conditions are met; otherwise publish only the terminal-integrity status reminder.",
      zh: "於 T+63 僅在所有披露條件均符合時發布 C52；否則只發布終端完整性狀態提醒。",
    },
    setup: [
      "No clue is released unless C52 is approved; C52 must contain only the sanitized payload.",
      "Do not publish C31 or reveal either assigned player's identity.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "Only the terminal-integrity reminder is shown.",
    followUpConnections: [],
    contingency: basicContingency,
  },
  E17: {
    guardianAction: {
      en: "At T+69 publish the final access-status notice.",
      zh: "於 T+69 發布最後存取狀態通知。",
    },
    setup: [
      "Keep the unified RECOVERY / AUTHORIZATION CODE terminal available through T+74:59 if the game has not ended.",
      "Do not start a vote, report or preservation task.",
    ],
    statusChanges: [noStatusChange],
    expectedOutcome: "The status notice appears; all unended games continue until a valid winning code or T+75.",
    followUpConnections: [],
    contingency: basicContingency,
  },
  E18: {
    guardianAction: {
      en: "At T+75 stop the timer and freeze the final result. Publish the winning result or NO_WINNER without starting a new task.",
      zh: "於 T+75 偏移停止計時並凍結最終結果。公布勝方或 NO_WINNER，不可開始新任務。",
    },
    setup: [
      "No further code submission is accepted after T+75.",
      "Post-game reveal follows only after the result is frozen.",
    ],
    statusChanges: ["The server sets NO_WINNER if neither P12 nor eligible X12 has been accepted."],
    expectedOutcome: "The game ends and later submissions are rejected.",
    followUpConnections: ["Post-game reveal is separate from active play."],
    contingency: "If the website fails, G1/G2 record the server-authoritative deadline and do not accept an out-of-system result.",
  },
};

export function getStaffEventGuide(eventCode: EventCode) {
  const publicDetails = PUBLIC_EVENT_GUIDE[eventCode];
  const activationProcedure: BilingualText = {
    en: `The server releases ${eventCode} when authoritative elapsed game time reaches T+${String(publicDetails.releaseMinute).padStart(2, "0")}. Manual early release is disabled.`,
    zh: `伺服器會在權威遊戲經過時間到達 T+${String(publicDetails.releaseMinute).padStart(2, "0")} 時發放 ${eventCode}。不允許提前手動發放。`,
  };
  return {
    eventCode,
    releaseMinute: publicDetails.releaseMinute,
    titleEn: publicDetails.titleEn,
    titleZh: publicDetails.titleZh,
    activationProcedure,
    playerAnnouncement: publicDetails.announcement,
    playerExperience: publicDetails.playerExperience,
    playerActions: publicDetails.playerActions,
    clueIds: publicDetails.clueIds,
    departments: publicDetails.departments,
    locations: publicDetails.locations,
    publicStatusImpact: publicDetails.statusImpact,
    guardianAction: STAFF_EVENT_GUIDE[eventCode].guardianAction,
    setup: STAFF_EVENT_GUIDE[eventCode].setup,
    statusChanges: STAFF_EVENT_GUIDE[eventCode].statusChanges,
    expectedOutcome: STAFF_EVENT_GUIDE[eventCode].expectedOutcome,
    followUpConnections: STAFF_EVENT_GUIDE[eventCode].followUpConnections,
    contingency: STAFF_EVENT_GUIDE[eventCode].contingency,
  };
}

