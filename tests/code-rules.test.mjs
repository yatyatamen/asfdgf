import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Project Evergreen exposes only Overview and Secure pages", async () => {
  const [overview, secure, migration] = await Promise.all([
    read("../src/app/page.tsx"),
    read("../src/app/secure/page.tsx"),
    read("../supabase/migrations/20261218161500_project_evergreen_final.sql"),
  ]);
  assert.match(migration, /R&D BASE/);
  assert.match(migration, /CYBER BASE/);
  assert.match(migration, /SECURITY BASE/);
  assert.match(migration, /INFRASTRUCTURE BASE/);
  assert.match(overview, /COUNTDOWN TIMER/);
  assert.match(overview, /ELAPSED TIME/);
  assert.match(overview, /HTW SYSTEM ANNOUNCEMENTS/);
  assert.match(secure, /HTW STAFF ACCESS/);
  assert.match(secure, /START PROJECT EVERGREEN/);
  assert.match(secure, /POST ANNOUNCEMENT/);
});

test("winning and Star Shield server rules are present", async () => {
  const [submit, centralCode, overview] = await Promise.all([
    read("../src/app/api/evergreen/submit/route.ts"),
    read("../src/utils/evergreen/code.ts"),
    read("../src/app/page.tsx"),
  ]);
  assert.match(centralCode, /evergreenCode|STAFF_PASSWORD|STAR_SHIELD_ACTIVATION_CODE|P12_EXPECTED_CODE|X12_EXPECTED_CODE/s);
  assert.match(submit, /STAR SQUAD|STAR_SQUAD_WIN/);
  assert.match(submit, /INSIDERS_WIN/);
  assert.match(submit, /STAR_SHIELD_BLOCK/);
  assert.match(submit, /SHIELD_CODE_VALID/);
  assert.match(submit, /action === "shield"/);
  assert.match(submit, /SHIELD_ACTIVE/);
  assert.match(submit, /action === "code"/);
  assert.match(centralCode, /KEEP-THE-LIGHT-ON/);
  assert.match(centralCode, /HTW-KEEP-1210-2347/);
  assert.doesNotMatch(submit, /NEXT_PUBLIC/);
  assert.match(overview, /if \(ended \|\| submitting \|\| !code\) return/);
  assert.match(overview, /<form onSubmit=\{\(event\) => \{ event\.preventDefault\(\); onSubmit\(\); \}\}>/);
  assert.match(overview, /submitting \? "SUBMITTING\.\.\." : button/);
  assert.match(overview, /popup\.action === "activate-shield"/);
  assert.match(overview, /body: JSON\.stringify\(\{ action: "shield", code \}\)/);
});

test("staff authentication uses server-only password and secure cookie", async () => {
  const [auth, centralCode, start, announcements] = await Promise.all([
    read("../src/app/api/evergreen/auth/route.ts"),
    read("../src/utils/evergreen/code.ts"),
    read("../src/app/api/evergreen/start/route.ts"),
    read("../src/app/api/evergreen/announcements/route.ts"),
  ]);
  assert.match(auth, /code\.staffPassword/);
  assert.match(centralCode, /STAFF_PASSWORD/);
  assert.match(auth, /httpOnly: true/);
  assert.match(auth, /sameSite: "strict"/);
  assert.match(auth, /export async function DELETE\(\)/);
  assert.match(auth, /maxAge: 0/);
  assert.match(auth, /SESSION_DURATION_SECONDS/);
  assert.match(auth, /expiresAt/);
  assert.match(auth, /MIN_SESSION_SECRET_BYTES = 32/);
  assert.match(auth, /timingSafeEqual/);
  assert.match(auth, /databaseStatus/);
  assert.match(auth, /staffConfigured/);
  assert.doesNotMatch(auth, /p12:|x12:|starShield:/);
  assert.match(await read("../src/app/secure/page.tsx"), /LOG OUT/);
  assert.match(start, /if \(!isStaff\(request\)\)/);
  assert.match(start, /error\.message\?\.slice\(0, 300\)/);
  assert.match(announcements, /if \(!isStaff\(request\)\)/);
});

test("Supabase migration has persistent state, timers, locations, announcements and atomic controls", async () => {
  const migration = await read("../supabase/migrations/20261218161500_project_evergreen_final.sql");
  assert.match(migration, /evergreen_game_state/);
  assert.match(migration, /evergreen_locations/);
  assert.match(migration, /evergreen_announcements/);
  assert.match(migration, /75 minutes/);
  assert.match(migration, /evergreen_start_game/);
  assert.match(migration, /started_at = started_at_value/);
  assert.match(migration, /star_shield_active = false/);
  assert.match(migration, /delete from public\.evergreen_announcements/);
  assert.match(migration, /evergreen_activate_shield/);
  assert.match(migration, /evergreen_end_game/);
  assert.match(migration, /p_winner = 'INSIDERS' and s\.star_shield_active/);
  assert.match(migration, /drop policy if exists "evergreen_state_public_read"/);
  assert.match(migration, /grant execute on function public\.evergreen_start_game\(\) to service_role/);
  assert.match(migration, /B04/);
  assert.match(migration, /B07/);
  assert.match(migration, /WELCOME CENTRE/);
  assert.match(migration, /SECOND FLOOR BRIDGE AREA/);
});

test("Supabase API grants allow public reads and restrict announcement inserts to the server role", async () => {
  const migration = await read("../supabase/migrations/20261218232000_evergreen_api_grants.sql");
  assert.match(migration, /grant select on table[\s\S]*to anon, authenticated, service_role/);
  assert.match(migration, /grant insert on table public\.evergreen_announcements to service_role/);
  assert.doesNotMatch(migration, /grant insert .* to anon|grant insert .* to authenticated/i);
});

test("starting a game uses a filtered delete to clear announcements", async () => {
  const [baseMigration, fixMigration] = await Promise.all([
    read("../supabase/migrations/20261218161500_project_evergreen_final.sql"),
    read("../supabase/migrations/20261218232200_evergreen_start_delete_guard.sql"),
  ]);
  assert.match(baseMigration, /delete from public\.evergreen_announcements where id is not null/);
  assert.match(fixMigration, /delete from public\.evergreen_announcements where id is not null/);
});

test("ending, expiring, and restarting a game reset the Star Shield", async () => {
  const [baseMigration, resetMigration, startMigration] = await Promise.all([
    read("../supabase/migrations/20261218161500_project_evergreen_final.sql"),
    read("../supabase/migrations/20261218232500_evergreen_shield_reset.sql"),
    read("../supabase/migrations/20261218232200_evergreen_start_delete_guard.sql"),
  ]);
  assert.match(baseMigration, /set status = 'GAME ENDED'[\s\S]*?star_shield_active = false/);
  assert.match(resetMigration, /set status = 'GAME ENDED'[\s\S]*?star_shield_active = false/);
  assert.match(baseMigration, /star_shield_active = false/);
  assert.match(startMigration, /star_shield_active = false/);
  assert.match(resetMigration, /create or replace function public\.evergreen_expire_game/);
});
