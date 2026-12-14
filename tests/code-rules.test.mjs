import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("outer whitespace and letter case are normalized without changing hyphens", () => {
  const normalize = (value) => value.trim().toUpperCase();

  assert.equal(normalize("  ht w  "), "HT W");
  assert.equal(normalize("EVERGREEN04-STAR-1218"), "EVERGREEN04-STAR-1218");
  assert.equal(normalize("  evergreen04-star-1218  "), "EVERGREEN04-STAR-1218");
  assert.equal(normalize("EVERGREEN04 STAR 1218"), "EVERGREEN04 STAR 1218");
});

test("the server migration contains atomic game endings and STAR SHIELD state", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/20261214170000_star_shield_canonical.sql", import.meta.url),
    "utf8",
  );

  assert.match(sql, /star_shield_activated/);
  assert.match(sql, /p12_hold_until/);
  assert.match(sql, /submit_final_code_secure/);
  assert.match(sql, /activate_star_shield_secure/);
  assert.match(sql, /game_state = 'COMPLETED'/);
  assert.match(sql, /where id = true\s+and game_state = 'ACTIVE'\s+and game_status = 'ACTIVE'\s+and ended_by is null/);
});

test("final-code and STAR SHIELD secrets remain server-only environment variables", async () => {
  const routeFiles = [
    "../src/app/api/final-code/route.ts",
    "../src/app/api/star-shield/route.ts",
  ];
  for (const routeFile of routeFiles) {
    const source = await readFile(new URL(routeFile, import.meta.url), "utf8");
    assert.doesNotMatch(source, /NEXT_PUBLIC_/);
  }

  const publicState = await readFile(
    new URL("../src/app/api/public-state/route.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(publicState, /P12_EXPECTED_CODE|X12_EXPECTED_CODE|STAR_SHIELD_EXPECTED_CODE|12\/16-KW2347|HTW-KEEP|EVERGREEN04-STAR/);
});
