import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

function extractFunction(sql, name) {
  const start = sql.indexOf(`create or replace function public.${name}`);
  assert.notEqual(start, -1, `${name} is defined in the canonical migration`);
  const bodyStart = sql.indexOf("as $$", start);
  const bodyEnd = sql.indexOf("$$;", bodyStart);
  assert.notEqual(bodyStart, -1, `${name} has a function body`);
  assert.notEqual(bodyEnd, -1, `${name} has a closed function body`);
  return sql.slice(bodyStart, bodyEnd);
}

test("final authorization normalization changes case and outer whitespace only", () => {
  const normalize = (value) => value.trim().toUpperCase();

  assert.equal(normalize("  ht w  "), "HT W");
  assert.equal(normalize("EVERGREEN04-STAR-1218"), "EVERGREEN04-STAR-1218");
  assert.equal(normalize("  evergreen04-star-1218  "), "EVERGREEN04-STAR-1218");
  assert.equal(normalize("EVERGREEN04 STAR 1218"), "EVERGREEN04 STAR 1218");
});

test("the public release schedule and clue archive match the canonical timeline", async () => {
  const [schedule, config, publicEventGuide, adminRoute, evidenceRoute, evidencePage, statusBoard, eventsPage] = await Promise.all([
    read("../src/utils/game/event-schedule.ts"),
    read("../src/utils/game/public-event-config.ts"),
    read("../src/utils/game/public-event-guide.ts"),
    read("../src/app/api/admin/route.ts"),
    read("../src/app/api/evidence/route.ts"),
    read("../src/app/evidence/page.tsx"),
    read("../src/components/StatusBoard.tsx"),
    read("../src/components/EventsTimeline.tsx"),
  ]);
  const expectedMinutes = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 57, 63, 69, 75];
  const actualMinutes = [...schedule.matchAll(/\bE\d{2}: (\d+),/g)].map(([, minute]) =>
    Number(minute),
  );
  assert.deepEqual(actualMinutes, expectedMinutes);

  const events = [...config.matchAll(
    /\{ id: "(E\d{2})", time: (\d+), visibility: "(PUBLIC|PRIVATE)"[\s\S]*?publicClueIds: \[([^\]]*)\]/g,
  )].map(([, id, minute, visibility, clueSource]) => ({
    id,
    minute: Number(minute),
    visibility,
    clues: [...clueSource.matchAll(/"(C\d{2})"/g)].map(([, clue]) => clue),
  }));
  assert.equal(events.length, 18);
  assert.deepEqual(events.map(({ minute }) => minute), expectedMinutes);
  assert.equal(events.find(({ id }) => id === "E14")?.visibility, "PUBLIC");
  assert.deepEqual(events.find(({ id }) => id === "E14")?.clues, ["C51"]);
  assert.deepEqual(events.find(({ id }) => id === "E09")?.clues, ["C14", "C29", "C39", "C40", "C41", "C50"]);
  assert.deepEqual(events.find(({ id }) => id === "E13")?.clues, ["C10", "C48", "C49", "C53"]);
  assert.deepEqual(events.find(({ id }) => id === "E16")?.clues, ["C52"]);
  assert.equal(events.find(({ id }) => id === "E18")?.minute, 75);

  assert.match(publicEventGuide, /followUp: \{\s*en: "Continue reviewing the evidence released so far\.",\s*zh: "請繼續檢視目前已公開的證據。",\s*\}/);
  assert.match(adminRoute, /eventCode === "E18"\s*\?\s*null\s*:\s*EVENT_RELEASE_MINUTES\[eventCode\]/);
  assert.match(adminRoute, /Object\.keys\(EVENT_RELEASE_MINUTES\) as EventCode\[\]/);
  assert.doesNotMatch(adminRoute, /\.length === 17/);

  const publicClues = events
    .filter(({ visibility }) => visibility === "PUBLIC")
    .flatMap(({ clues }) => clues);
  const expectedClues = [
    ...Array.from({ length: 30 }, (_, index) => `C${String(index + 1).padStart(2, "0")}`),
    ...Array.from({ length: 18 }, (_, index) => `C${String(index + 32).padStart(2, "0")}`),
    "C50",
    "C51",
    "C52",
    "C53",
  ];
  assert.equal(publicClues.length, 52);
  assert.deepEqual([...new Set(publicClues)].sort(), expectedClues.sort());
  assert.doesNotMatch(config, /C31/);
  assert.match(config, /C50: "At least one embedded operative is among the Star Squad assignments\."/);
  assert.match(config, /C51: "A second independent embedded credential is confirmed\."/);
  assert.match(evidenceRoute, /getPlayerAccount\(\)/);
  assert.match(evidenceRoute, /event\.visibility === "PUBLIC"/);
  assert.doesNotMatch(evidenceRoute, /department/i);
  assert.doesNotMatch(`${evidencePage}\n${statusBoard}\n${eventsPage}`, /public_event_feed|postgres_changes/);
});

test("the V6 archive contains all 52 public IDs and C31 stays private", async () => {
  const [config, evidenceRoute, constants] = await Promise.all([
    read("../src/utils/game/public-event-config.ts"),
    read("../src/app/api/evidence/route.ts"),
    read("../src/utils/game/constants.ts"),
  ]);

  assert.match(config, /PUBLIC_CLUE_IDS/);
  assert.match(evidenceRoute, /PUBLIC_CLUE_IDS\.includes/);
  assert.doesNotMatch(evidenceRoute, /C31/);
  assert.doesNotMatch(config, /C31/);
  assert.match(constants, /MORSE_WARNING_SECONDS = 12 \* 60/);
  assert.match(constants, /MORSE_SIGNAL_RELEASE_SECONDS = 12 \* 60 \+ 30/);
  assert.match(constants, /MORSE_TEXT_FALLBACK_SECONDS = 12 \* 60 \+ 50/);
});

test("the public directory uses the four specified department bases", async () => {
  const [directory, staffGuide] = await Promise.all([
    read("../src/components/DepartmentDirectory.tsx"),
    read("../src/utils/game/staff-event-guide.ts"),
  ]);
  assert.doesNotMatch(directory, /\bplayers\b|players:/);
  assert.match(directory, /location: "B04"/);
  assert.match(directory, /location: "B07"/);
  assert.match(directory, /location: "Welcome Centre \(1F\)"/);
  assert.match(directory, /location: "Second Floor — Bridge Area"/);
  assert.match(directory, /Room 215 is not a fifth department/);
  assert.match(directory, /Keep walking routes, stairs and exits clear/);
  assert.match(staffGuide, /privately deliver a separate C31 copy to X1 and X2/);
  assert.match(staffGuide, /90 seconds to choose STAY, DEFECT or NEUTRAL/);
});

test("corrected public clue references do not reveal retired or private values", async () => {
  const [config, evidenceRoute, eventRoute, stateRoute] = await Promise.all([
    read("../src/utils/game/public-event-config.ts"),
    read("../src/app/api/evidence/route.ts"),
    read("../src/app/api/events/route.ts"),
    read("../src/app/api/public-state/route.ts"),
  ]);

  assert.match(config, /C10: "H-001 index record identifies H-001 and EP-MUT-005 only\."/);
  assert.doesNotMatch(config, /H0011218/);
  assert.match(config, /C24: "Star Tag front: EVG-04 only\."/);
  assert.doesNotMatch(config, /C24[^,\n]*H-001/);
  assert.match(config, /C46: "The public record exposes the metadata format only; it contains no answer values\."/);
  assert.match(evidenceRoute, /C37\/C38 must validate its mirror checksum/);
  assert.doesNotMatch(`${eventRoute}\n${stateRoute}`, /C31/);
  assert.doesNotMatch(`${eventRoute}\n${stateRoute}`, /STAR SHIELD|Insider route|X12 disabled|P12|HTW-KEEP|KW2347/);
});

test("final codes and MIRROR RESTORE use serialized server-only transitions", async () => {
  const [migration, unlockedMigration, finalRoute, shieldRoute, publicState, adminTerminal] = await Promise.all([
    read("../supabase/migrations/20261216060000_project_evergreen_v2_canonical.sql"),
    read("../supabase/migrations/20261217000000_unlocked_final_terminals.sql"),
    read("../src/app/api/final-code/route.ts"),
    read("../src/app/api/mirror-restore/route.ts"),
    read("../src/app/api/public-state/route.ts"),
    read("../src/app/api/admin/final-terminal/route.ts"),
  ]);
  const finalCode = extractFunction(unlockedMigration, "submit_final_code_secure");
  const x2Decision = extractFunction(migration, "submit_x2_decision");
  const shield = extractFunction(unlockedMigration, "activate_mirror_restore_secure");
  const hold = extractFunction(migration, "activate_system_hold_secure");
  const deadline = extractFunction(migration, "complete_game_if_elapsed");

  assert.ok(finalCode.indexOf("for update") < finalCode.indexOf("from public.secret_role_assignments"));
  assert.match(finalCode, /secret_role is null or secret_role not in \('X1', 'X2'\)/);
  assert.doesNotMatch(finalCode, /elapsed < 3420/);
  assert.doesNotMatch(finalCode, /board\.p12_hold_until/);
  assert.doesNotMatch(finalCode, /board\.x2_choice/);
  assert.doesNotMatch(finalCode, /board\.mirror_restore_active/);
  assert.match(finalCode, /perform public\.complete_game_if_elapsed\(\)/);
  assert.match(finalCode, /accepted_code_type = p_code_type/);

  assert.doesNotMatch(shield, /elapsed < 2400/);
  assert.doesNotMatch(shield, /mirror_restore_authorized is not true/);
  assert.match(shield, /secret_role is not null/);
  assert.match(shield, /mirror_restore_active = true/);
  assert.match(shield, /insider_route_disabled = true/);
  assert.match(shield, /insider_route_enabled = false/);
  assert.match(shield, /system_hold_enabled = false/);
  assert.match(shield, /p12_hold_until = null/);
  assert.doesNotMatch(shield, /timer_started_at\s*=/);
  assert.doesNotMatch(shield, /ended_by\s*=/);

  assert.match(hold, /secret_role is distinct from 'X1'/);
  assert.match(hold, /elapsed < 3420/);
  assert.match(hold, /elapsed >= 4200/);
  assert.match(hold, /interval '120 seconds'/);
  assert.match(hold, /mirror_restore_active/);
  assert.match(deadline, /elapsed < 4500/);
  assert.match(deadline, /ended_by = 'NO_WINNER'/);
  assert.match(deadline, /timer_started_at = null/);
  assert.ok(x2Decision.indexOf("for update") < x2Decision.indexOf("from public.secret_role_assignments"));
  assert.match(x2Decision, /operation_timestamp >= decision\.deadline_at/);

  assert.match(finalRoute, /process\.env\.P12_EXPECTED_CODE/);
  assert.match(finalRoute, /process\.env\.X12_EXPECTED_CODE/);
  assert.doesNotMatch(finalRoute, /FINAL_CODE_RELEASE_SECONDS|elapsedSeconds >= 3420/);
  assert.match(shieldRoute, /process\.env\.MIRROR_RESTORE_EXPECTED_CODE/);
  assert.doesNotMatch(shieldRoute, /elapsedSeconds >= 2400|mirror_restore_authorized/);
  assert.doesNotMatch(publicState, /FINAL_CODE_RELEASE_SECONDS|elapsedSeconds >= 3420/);
  assert.doesNotMatch(adminTerminal, /runtime\.elapsedSeconds < 2400/);
  assert.doesNotMatch(`${finalRoute}\n${shieldRoute}\n${publicState}`, /NEXT_PUBLIC_/);
  assert.doesNotMatch(publicState, /P12_EXPECTED_CODE|X12_EXPECTED_CODE|MIRROR_RESTORE_EXPECTED_CODE|STAR SHIELD/);
});

test("private C31 delivery and retired report/public-release actions are isolated", async () => {
  const [config, events, publicState, portal, migration] = await Promise.all([
    read("../src/utils/game/public-event-config.ts"),
    read("../src/app/api/events/route.ts"),
    read("../src/app/api/public-state/route.ts"),
    read("../src/app/api/secret-portal/route.ts"),
    read("../supabase/migrations/20261216060000_project_evergreen_v2_canonical.sql"),
  ]);
  assert.doesNotMatch(config, /C31/);
  assert.doesNotMatch(`${events}\n${publicState}`, /C31_PRIVATE_DOCUMENT|C31_PRIVATE_INSTRUCTIONS/);
  assert.match(portal, /getRestrictedSession\(\)/);
  assert.match(portal, /c31Document: deliveredAt \? C31_PRIVATE_DOCUMENT : null/);
  assert.doesNotMatch(portal, /save_x1_report|confirm_reveal_order|C31 PUBLIC RELEASE/);
  assert.match(migration, /drop function if exists public\.confirm_x2_reveal_order\(uuid, text\)/);
  assert.match(migration, /revoke all on table public\.public_event_feed from public, anon, authenticated/);
  assert.match(migration, /alter publication supabase_realtime drop table public\.public_event_feed/);
});
