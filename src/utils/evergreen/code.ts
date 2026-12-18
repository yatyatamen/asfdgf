import "server-only";

function normalize(value: string) {
  return value.trim().toUpperCase();
}

export const code = {
  staffPassword: process.env.STAFF_PASSWORD ?? "",
  starShield: normalize(process.env.STAR_SHIELD_ACTIVATION_CODE ?? ""),
  p12: normalize(process.env.P12_EXPECTED_CODE ?? "KEEP-THE-LIGHT-ON"),
  x12: normalize(process.env.X12_EXPECTED_CODE ?? "HTW-KEEP-1210-2347"),
};
