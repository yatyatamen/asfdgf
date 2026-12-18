import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("V7 routes and department IDs are present", async () => {
  const constants = await read("../src/utils/v7/constants.ts");
  assert.match(constants, /RD-01[\s\S]*RD-04/);
  assert.match(constants, /CY-01[\s\S]*CY-04/);
  assert.match(constants, /SE-01[\s\S]*SE-04/);
  assert.match(constants, /IN-01[\s\S]*IN-04/);
  assert.match(constants, /\["RD", "CY", "SEC", "INF"\]|RD[\s\S]*CY[\s\S]*SEC[\s\S]*INF/);
});

test("V7 password uses server-only normalization and a hashed server value", async () => {
  const [password, recovery, env] = await Promise.all([
    read("../src/utils/v7/password.ts"),
    read("../src/app/api/v7/recovery/route.ts"),
    read("../.env.example"),
  ]);
  assert.match(password, /V7_FINAL_PASSWORD_HASH/);
  assert.match(password, /normalizeV7Password/);
  assert.doesNotMatch(password, /NEXT_PUBLIC/);
  assert.doesNotMatch(recovery, /NEXT_PUBLIC|KEEP-THE-LIGHT-ON/);
  assert.match(recovery, /Reference not accepted\. Re-check the four source records\./);
  assert.match(env, /V7_FINAL_PASSWORD_HASH=/);
});

test("department payload is scoped and team notes are capped", async () => {
  const department = await read("../src/app/api/v7/department/[departmentId]/route.ts");
  assert.match(department, /player\.profile\.department !== departmentId/);
  assert.match(department, /body\.note\.length > 500/);
});

test("retired V6 routes and public APIs return 410", async () => {
  const [finalCode, mirror, events, admin] = await Promise.all([
    read("../src/app/api/final-code/route.ts"),
    read("../src/app/api/mirror-restore/route.ts"),
    read("../src/app/api/events/route.ts"),
    read("../src/app/api/admin/route.ts"),
  ]);
  assert.match(finalCode, /410/);
  assert.match(mirror, /410/);
  assert.match(events, /410/);
  assert.match(admin, /410/);
});

test("V7 migration preserves audit and final success state", async () => {
  const migration = await read("../supabase/migrations/20261218040000_project_evergreen_v7.sql");
  assert.match(migration, /v7_password_attempts/);
  assert.match(migration, /v7_audit_log/);
  assert.match(migration, /password_accepted_at/);
  assert.match(migration, /star_shield_complete/);
  assert.match(migration, /x2_choice.*PROTECT.*DISCLOSE/);
});
