export const V7_DEPARTMENTS = [
  { id: "RD", nameEn: "R&D", nameZh: "研發" },
  { id: "CY", nameEn: "Cyber", nameZh: "網絡" },
  { id: "SEC", nameEn: "Security", nameZh: "保安" },
  { id: "INF", nameEn: "Infrastructure", nameZh: "基礎設施" },
] as const;

export type V7DepartmentId = (typeof V7_DEPARTMENTS)[number]["id"];

export const V7_MAIN_CLUE_IDS: Record<V7DepartmentId, readonly string[]> = {
  RD: ["RD-01", "RD-02", "RD-03", "RD-04"],
  CY: ["CY-01", "CY-02", "CY-03", "CY-04"],
  SEC: ["SE-01", "SE-02", "SE-03", "SE-04"],
  INF: ["IN-01", "IN-02", "IN-03", "IN-04"],
};

export function isV7Department(value: unknown): value is V7DepartmentId {
  return typeof value === "string" && V7_DEPARTMENTS.some(({ id }) => id === value);
}
