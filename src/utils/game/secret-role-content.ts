import "server-only";

export const X1_PRIVATE_BRIEFING = {
  identity:
    "You are a legitimate member of the Star Squad who is secretly acting under Kevin's instructions. Your public department role remains valid. Participate normally and do not behave like an obvious villain. Your goal is to keep the investigation within limits that HTW can control—not to endanger anyone or disrupt the real event.",
  knownFacts: [
    "Kevin wants the original H-001 records to remain under HTW control.",
    "Your instruction is to prevent the original report from leaving without authorization.",
    "C31 is delivered as a sealed paper order. Keep it confidential and do not show it to other players.",
    "You do not know Ivan's current whereabouts, and you have no proof that Kevin personally performed the December 10 login or box movement.",
  ],
  objectives: [
    "Keep the team focused on verifiable evidence rather than speculation.",
    "Encourage a controlled handover or internal review as a possible outcome.",
    "Avoid allowing an unsupported accusation against a named person to become a confirmed fact.",
    "At the final decision, advocate for HTW-controlled custody if it remains a plausible option.",
  ],
  permittedActions: [
    "Share genuine evidence and your ordinary department findings.",
    "Ask players to distinguish confirmed fact, supported inference and unknown.",
    "Argue for controlled custody using in-game reasoning.",
    "Privately discuss your secret objective with X2 if the game rules permit.",
  ],
  prohibitedActions: [
    "Never destroy, hide, swap, withhold or damage evidence.",
    "Never impersonate a Guardian, operate real equipment or obstruct another player.",
    "Never claim that evidence proves Kevin personally logged in or that Ivan is dead.",
    "Never show C31 or this supplement to other players.",
    "Never turn an in-game secret identity into real-life accusations.",
  ],
} as const;

export const X1_MISSIONS = [
  { id: "T00-15", title: "Evidence Source Review", start: 0, end: 15 },
  { id: "T15-30", title: "Timeline Cross-check", start: 15, end: 30 },
  { id: "T30-45", title: "Interpretation Limits", start: 30, end: 45 },
  { id: "T45-55", title: "Custody Options Review", start: 45, end: 55 },
  { id: "T55-70", title: "Final Authorization Readiness", start: 55, end: 70 },
] as const;

export const X2_TASKS = {
  "X2-T01": {
    title: "Timeline Discrepancy Report",
    unlockMinute: 0,
    closeMinute: 20,
    result: "DISCREPANCY FOUND",
    sourceOptions: ["OFFICIAL_ANNOUNCEMENT", "ORIGINAL_RESEARCH_RECORD"],
  },
  "X2-T02": {
    title: "Account Identity Review",
    unlockMinute: 20,
    closeMinute: 35,
    result: "OPERATOR IDENTITY NOT CAPTURED",
    sourceOptions: ["KW_ACCOUNT_ACTIVITY"],
  },
  "X2-T03": {
    title: "Original-Copy Continuity Review",
    unlockMinute: 35,
    closeMinute: 50,
    result: "ORIGINAL COPY MAY BE PRESERVED",
    sourceOptions: ["C16", "C28", "C30"],
  },
} as const;

export const X2_IDENTITY_REVELATION =
  "Your earlier investigation records were mirrored to Executive Control. You must now choose whether to continue cooperating, remain neutral or defect. This is a fictional record-custody decision, not a finding about any person's real-world actions. The full C31 document remains confidential.";

export const C31_PRIVATE_DOCUMENT = {
  date: "2026-12-18",
  source: "Encrypted HTW Executive Channel",
  recipient: "Two assigned internal agents",
  subject: "H-001 Custody Directive",
  bodyEn:
    "The Star Squad has been deployed to reconstruct the incident record. Your primary task is to ensure that the original H-001 research index remains within HTW's control.\n\nDo not allow an unverified copy to be treated as a complete original. Do not allow an inference to be written as a confirmed fact. If anyone proposes public release, ask them to explain the source, integrity and possible private information involved.\n\nYou do not need to destroy any evidence or stop the investigation. You only need to influence how the team interprets the evidence and how it handles the original record at the end.\n\nRemember: control of the record matters more than protecting one person's reputation.",
  bodyZh:
    "Star Squad 已奉命重建事件紀錄。你們的首要任務，是確保 H-001 原始研究索引仍然留在 HTW 的控制範圍內。\n\n不要讓未經核實的副本被當成完整原件。不要讓推論被寫成已確認事實。若有人提出公開資料，要求他們先說明資料來源、完整性及可能涉及的私人資料。\n\n你們不需要破壞任何證物，也不需要阻止調查。你們只需要影響團隊如何理解證據，以及最後如何處理原始紀錄。\n\n記住：紀錄的控制權，比保護一個人的名聲更重要。",
  staffNote:
    "This fictional order does not prove that Kevin personally performed the December 10 login, moved the Evidence Box, or caused Ivan's disappearance.",
} as const;

export const X2_DECISION_BRANCHES = {
  CONTINUE: {
    titleEn: "EXECUTIVE CONTROL — ORDER RETAINED",
    titleZh: "行政控制 — 命令維持",
    messageEn:
      "An internal recovery contact has confirmed continued cooperation with Executive Control. The original directive remains under restricted custody. The investigation continues, but no public disclosure has been authorized.",
    messageZh:
      "一名內部回收聯絡人確認繼續配合行政控制。原始指令仍受限制保管。調查將繼續，但尚未授權公開披露。",
  },
  STAY_NEUTRAL: {
    titleEn: "EXECUTIVE CONTROL — INTERNAL REVIEW",
    titleZh: "行政控制 — 內部審查",
    messageEn:
      "An internal recovery contact has withdrawn from further executive involvement. The final order remains under restricted review. The investigation will proceed using independently verified evidence.",
    messageZh:
      "一名內部回收聯絡人已退出進一步的行政行動。最終命令仍受限制審查。調查將以獨立核實的證據繼續。",
  },
  DEFECT: {
    titleEn: "INTERNAL BETRAYAL — DISCLOSURE INITIATED",
    titleZh: "內部倒戈 — 披露程序已啟動",
    messageEn:
      "An internal recovery contact has challenged Executive Control's final order. The original directive is being submitted for independent verification. Evidence preservation remains the priority.",
    messageZh:
      "一名內部回收聯絡人對行政控制的最終命令提出質疑。原始指令正交由獨立核實。保存證據仍然是首要任務。",
  },
} as const;

export const C31_APPROVED_PUBLIC_SUMMARY = {
  titleEn: "EXECUTIVE CONTROL ORDER VERIFIED",
  titleZh: "行政控制命令已核實",
  bodyEn:
    "AN INTERNAL SOURCE HAS PROVIDED VERIFIED INFORMATION. EXECUTIVE CONTROL'S FINAL ORDER IS NOW PART OF THE EVIDENCE REVIEW. The source's identity remains protected unless the source has explicitly agreed to disclose it.",
  bodyZh:
    "內部消息來源已提供經核實的資料。行政控制的最終命令現已納入證據審查。除非消息來源明確同意公開身份，否則其身份仍受保護。",
} as const;
