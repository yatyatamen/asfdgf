import "server-only";

import type { EventCode } from "@/utils/game/event-schedule";

export type PublicLocationId =
  | "ROOM_215"
  | "WELCOME_CENTRE"
  | "SECOND_FLOOR_LARGE_ROOM"
  | "WEBSITE_STATUS_BOARD"
  | "WEBSITE_MORSE_PAGE"
  | "WEBSITE_FINAL_CODE_PAGE";

export const PUBLIC_LOCATION_LABELS: Record<PublicLocationId, string> = {
  ROOM_215: "Room 215",
  WELCOME_CENTRE: "Welcome Centre",
  SECOND_FLOOR_LARGE_ROOM: "Second Floor Large Room",
  WEBSITE_STATUS_BOARD: "Website Status Board",
  WEBSITE_MORSE_PAGE: "Website MORSE Page",
  WEBSITE_FINAL_CODE_PAGE: "Website Final Code Page",
};

export const PUBLIC_CLUE_LOCATION_IDS: Readonly<Record<string, PublicLocationId>> = {
  C01: "ROOM_215",
  C02: "SECOND_FLOOR_LARGE_ROOM",
  C03: "SECOND_FLOOR_LARGE_ROOM",
  C04: "SECOND_FLOOR_LARGE_ROOM",
  C05: "ROOM_215",
  C06: "WELCOME_CENTRE",
  C07: "WELCOME_CENTRE",
  C08: "ROOM_215",
  C09: "WELCOME_CENTRE",
  C10: "ROOM_215",
  C11: "WELCOME_CENTRE",
  C12: "SECOND_FLOOR_LARGE_ROOM",
  C13: "SECOND_FLOOR_LARGE_ROOM",
  C14: "SECOND_FLOOR_LARGE_ROOM",
  C15: "WELCOME_CENTRE",
  C16: "WELCOME_CENTRE",
  C17: "ROOM_215",
  C18: "WELCOME_CENTRE",
  C19: "ROOM_215",
  C20: "ROOM_215",
  C21: "WELCOME_CENTRE",
  C22: "WELCOME_CENTRE",
  C23: "WELCOME_CENTRE",
  C24: "ROOM_215",
  C25: "SECOND_FLOOR_LARGE_ROOM",
  C26: "SECOND_FLOOR_LARGE_ROOM",
  C27: "SECOND_FLOOR_LARGE_ROOM",
  C28: "WELCOME_CENTRE",
  C29: "SECOND_FLOOR_LARGE_ROOM",
  C30: "WELCOME_CENTRE",
  C32: "WELCOME_CENTRE",
  C33: "ROOM_215",
  C34: "ROOM_215",
  C35: "ROOM_215",
  C36: "SECOND_FLOOR_LARGE_ROOM",
  C37: "ROOM_215",
  C38: "ROOM_215",
  C39: "SECOND_FLOOR_LARGE_ROOM",
  C40: "ROOM_215",
  C41: "SECOND_FLOOR_LARGE_ROOM",
  C42: "ROOM_215",
  C43: "SECOND_FLOOR_LARGE_ROOM",
  C44: "WELCOME_CENTRE",
  C45: "ROOM_215",
  C46: "SECOND_FLOOR_LARGE_ROOM",
  C47: "ROOM_215",
  C48: "ROOM_215",
  C49: "ROOM_215",
  C50: "ROOM_215",
  C51: "ROOM_215",
  C52: "ROOM_215",
};

export type PublicEventConfig = {
  id: EventCode;
  time: number;
  visibility: "PUBLIC";
  isReleased: false;
  publicTitle: { zh: string };
  publicDescription: { zh: string };
  publicClueIds: string[];
  physicalLocationIds: PublicLocationId[];
};

export const PUBLIC_SHIELD_CLUE_TEXT: Readonly<Record<"C50" | "C51" | "C52", string>> = {
  C50: "GRINCH ARCHIVE RECOVERY. If an unauthorized executive override is detected, the original archive has a recovery routine. Recovery code format: [ASSET ID]-STAR-[INCIDENT DATE MMDD]. If activated, this routine cancels current and future executive interference. It does not identify who changed the records.",
  C51: "HTW CHRISTMAS ASSET REGISTER. Asset name: Christmas Star. Asset ID: EVERGREEN-04. For system entry, remove the hyphen from the asset ID.",
  C52: "INCIDENT CONTROL LOG. The H-001 incident date is December 18, 2026. Recovery records use the date format MMDD.",
};

export const PUBLIC_EVENT_CONFIG: readonly PublicEventConfig[] = [
  { id: "E01", time: 0, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "緊急部署" }, publicDescription: { zh: "Project Evergreen 調查正式開始。請各小組前往指定位置，聽取任務簡介，並開始整理已公開的資料。" }, publicClueIds: ["C08"], physicalLocationIds: ["ROOM_215"] },
  { id: "E02", time: 4, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "聖誕停電事件" }, publicDescription: { zh: "第一批歷史資料已經開放。請檢查舊有活動記錄及研究資料，留意事件日期和研究紀錄之間的差異。" }, publicClueIds: ["C01", "C04"], physicalLocationIds: ["ROOM_215", "SECOND_FLOOR_LARGE_ROOM"] },
  { id: "E03", time: 8, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "檔案失蹤" }, publicDescription: { zh: "最新一批檔案已經解鎖。請整理員工紀錄、私人日記及外部調度資料，嘗試建立事件時間線。" }, publicClueIds: ["C02", "C13", "C33"], physicalLocationIds: ["SECOND_FLOOR_LARGE_ROOM", "ROOM_215"] },
  { id: "E04", time: 12, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "神秘訊號" }, publicDescription: { zh: "一項不明訊號已經被系統記錄。請查看事件地圖及通訊提示，並留意網站稍後出現的訊號。" }, publicClueIds: ["C34"], physicalLocationIds: ["ROOM_215", "WEBSITE_MORSE_PAGE"] },
  { id: "E05", time: 16, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "醫療警示" }, publicDescription: { zh: "新的登入及通訊紀錄已經開放。請比較不同資料中的時間、來源及訊號記錄，確認哪些內容能夠互相對應。" }, publicClueIds: ["C03", "C05", "C35", "C47"], physicalLocationIds: ["SECOND_FLOOR_LARGE_ROOM", "ROOM_215"] },
  { id: "E06", time: 20, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "第一個謊言" }, publicDescription: { zh: "運送、財務及公開聲明資料已經解鎖。請對照不同紀錄，找出內容上不一致的地方。" }, publicClueIds: ["C06", "C19", "C36", "C42", "C45"], physicalLocationIds: ["WELCOME_CENTRE", "ROOM_215", "SECOND_FLOOR_LARGE_ROOM"] },
  { id: "E07", time: 24, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "網絡鎖定" }, publicDescription: { zh: "新的權限及財務紀錄已經開放。請檢查資料存取權限，並留意仍然缺失的紀錄。" }, publicClueIds: ["C09", "C20", "C22"], physicalLocationIds: ["WELCOME_CENTRE", "ROOM_215"] },
  { id: "E08", time: 28, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "沉默證人" }, publicDescription: { zh: "新的證人及保安紀錄已經公開。請比較證詞、閉路電視紀錄及臨時憑證資料，分辨哪些事情已經證實，哪些仍然未知。" }, publicClueIds: ["C07", "C15", "C21", "C44"], physicalLocationIds: ["WELCOME_CENTRE"] },
  { id: "E09", time: 32, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "聖誕錄音" }, publicDescription: { zh: "新的日程及研究備忘錄已經開放。請比較不同版本的文件，檢查日期、簽署及內容是否一致。" }, publicClueIds: ["C14", "C29", "C39", "C40", "C41", "C50"], physicalLocationIds: ["SECOND_FLOOR_LARGE_ROOM", "ROOM_215"] },
  { id: "E10", time: 36, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "內部調查" }, publicDescription: { zh: "新的設施模擬紀錄及個人資料已經開放。請將資料放回時間線，並檢查不同紀錄之間的關係。" }, publicClueIds: ["C17", "C23", "C37", "C38", "C51"], physicalLocationIds: ["ROOM_215", "WELCOME_CENTRE"] },
  { id: "E11", time: 40, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "GRINCH 系統協定" }, publicDescription: { zh: "GRINCH 系統的原始政策及修改紀錄已經開放。請比較原本的系統規則與後來的改動，找出紀錄管理方式有何變化。" }, publicClueIds: ["C11", "C12", "C16", "C18", "C25", "C26", "C27", "C28", "C30", "C43", "C46", "C52"], physicalLocationIds: ["SECOND_FLOOR_LARGE_ROOM", "WELCOME_CENTRE"] },
  { id: "E12", time: 44, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "緊急封鎖（模擬）" }, publicDescription: { zh: "系統現正進入模擬緊急封鎖狀態。這只屬於遊戲內的系統提示，不會限制任何人的行動或出入。請繼續調查。" }, publicClueIds: [], physicalLocationIds: ["WEBSITE_STATUS_BOARD"] },
  { id: "E13", time: 48, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "最後授權" }, publicDescription: { zh: "最後一批原始研究索引資料已經準備好。完成 P06 紙本驗證，或經 Guardian 協助確認後，相關資料便會正式開放。" }, publicClueIds: ["C10", "C48"], physicalLocationIds: ["SECOND_FLOOR_LARGE_ROOM", "ROOM_215"] },
  { id: "E14", time: 52, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "Ivan 的最後來信" }, publicDescription: { zh: "Ivan 的最後來信已經公開。請閱讀新資料，並將內容與之前已開放的紀錄作比較。" }, publicClueIds: ["C32"], physicalLocationIds: ["WELCOME_CENTRE"] },
  { id: "E15", time: 57, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "H-001 行動" }, publicDescription: { zh: "H-001 識別展示現已開放。請仔細查看 Star Tag 的正面及背面，並將已收集的資料用於最後授權程序。" }, publicClueIds: ["C24", "C49"], physicalLocationIds: ["ROOM_215"] },
  { id: "E16", time: 63, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "終端完整性警告" }, publicDescription: { zh: "系統完整性警告：目前授權程序仍未完成。請檢查終端狀態，並確認是否仍有時間完成最後授權。" }, publicClueIds: [], physicalLocationIds: ["WEBSITE_STATUS_BOARD"] },
  { id: "E17", time: 69, visibility: "PUBLIC", isReleased: false, publicTitle: { zh: "最後存取時限" }, publicDescription: { zh: "最後授權時限已經開始。P12 是唯一有效的最終提交方式，請使用已收集的資料完成授權。" }, publicClueIds: [], physicalLocationIds: ["WEBSITE_FINAL_CODE_PAGE", "WEBSITE_STATUS_BOARD"] },
] as const;

export const PUBLIC_EVENT_BY_ID = Object.fromEntries(
  PUBLIC_EVENT_CONFIG.map((event) => [event.id, event]),
) as Record<EventCode, PublicEventConfig>;
