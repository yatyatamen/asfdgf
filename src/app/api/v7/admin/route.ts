import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getGuardianUser } from "@/utils/supabase/guardian";
import { isV7Department } from "@/utils/v7/constants";

function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function audit(admin: ReturnType<typeof createAdminClient>, actorId: string, action: string, department: string | null, outcome: string, objectId: string | null, reason?: string) {
  await admin.from("v7_audit_log").insert({
    actor_id: actorId,
    action,
    department,
    outcome,
    object_type: "v7",
    object_id: objectId,
    reason: reason ?? null,
  });
}

export async function GET() {
  const guardian = await getGuardianUser();
  if (!guardian) return error("Guardian access required.", 401);
  const admin = createAdminClient();
  const [departments, releases, reports, state, auditRows] = await Promise.all([
    admin.from("v7_departments").select("id,name_en,name_zh,route_state"),
    admin.from("v7_clue_releases").select("clue_id,department,released_at").order("released_at", { ascending: false }),
    admin.from("v7_department_reports").select("department,findings,source_ids,unknowns,verification_state,reviewed_at"),
    admin.from("v7_session_state").select("first_briefing_enabled,final_exchange_enabled,recovery_enabled,password_accepted_at,star_shield_complete,x2_choice").eq("id", true).maybeSingle(),
    admin.from("v7_audit_log").select("id,actor_id,action,object_id,department,outcome,reason,created_at").order("created_at", { ascending: false }).limit(200),
  ]);
  return NextResponse.json({
    departments: departments.data ?? [],
    releases: releases.data ?? [],
    reports: reports.data ?? [],
    state: state.data ?? null,
    audit: auditRows.data ?? [],
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const guardian = await getGuardianUser();
  if (!guardian) return error("Guardian access required.", 401);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return error("An action is required.");

  const admin = createAdminClient();
  const department = typeof body.department === "string" && isV7Department(body.department) ? body.department : null;

  if (body.action === "release_clue") {
    if (!department || typeof body.clueId !== "string") return error("Department and clue ID are required.");
    const clueId = body.clueId.trim();
    if (!clueId) return error("Clue ID is required.");
    const { data: clue } = await admin.from("v7_clues").select("id").eq("id", clueId).maybeSingle();
    if (!clue) {
      const { error: insertError } = await admin.from("v7_clues").insert({
        id: clueId,
        department,
      });
      if (insertError) return error("Clue release could not be recorded.", 503);
    }
    const releasedAt = new Date().toISOString();
    const [releaseResult, clueResult] = await Promise.all([
      admin.from("v7_clue_releases").insert({ clue_id: clueId, department, actor_id: guardian.id, released_at: releasedAt }),
      admin.from("v7_clues").update({ released: true, release_actor: guardian.id, released_at: releasedAt }).eq("id", clueId),
    ]);
    if (releaseResult.error || clueResult.error) return error("Clue release could not be recorded.", 503);
    await audit(admin, guardian.id, "CLUE_RELEASED", department, "SUCCESS", clueId);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_report_status") {
    if (!department || !["SUBMITTED", "RETURNED", "VERIFIED"].includes(String(body.status))) return error("Department and report status are required.");
    const status = body.status as "SUBMITTED" | "RETURNED" | "VERIFIED";
    const { error: reportError } = await admin.from("v7_department_reports").upsert({
      department,
      verification_state: status,
      reviewer_id: guardian.id,
      reviewed_at: new Date().toISOString(),
    });
    if (reportError) return error("Report status could not be recorded.", 503);
    await admin.from("v7_departments").update({ route_state: status, updated_at: new Date().toISOString() }).eq("id", department);
    await audit(admin, guardian.id, "REPORT_STATUS_CHANGED", department, status, department);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "release_ciphertext") {
    if (!department) return error("Department is required.");
    const { data: report } = await admin.from("v7_department_reports").select("verification_state").eq("department", department).maybeSingle();
    if (report?.verification_state !== "VERIFIED") return error("Ciphertext release requires a VERIFIED report.", 409);
    await audit(admin, guardian.id, "FRAGMENT_RELEASED", department, "SUCCESS", department);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_window") {
    if (body.window !== "FIRST" && body.window !== "FINAL") return error("A valid exchange window is required.");
    if (typeof body.enabled !== "boolean") return error("Enabled state is required.");
    const update = body.window === "FIRST"
      ? { first_briefing_enabled: body.enabled, updated_at: new Date().toISOString() }
      : { final_exchange_enabled: body.enabled, updated_at: new Date().toISOString() };
    const { error: stateError } = await admin.from("v7_session_state").update(update).eq("id", true);
    if (stateError) return error("Exchange window could not be changed.", 503);
    await audit(admin, guardian.id, body.enabled ? "EXCHANGE_OPENED" : "EXCHANGE_CLOSED", null, "SUCCESS", body.window);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_recovery") {
    if (typeof body.enabled !== "boolean") return error("Enabled state is required.");
    const { error: stateError } = await admin.from("v7_session_state").update({ recovery_enabled: body.enabled, updated_at: new Date().toISOString() }).eq("id", true);
    if (stateError) return error("Recovery state could not be changed.", 503);
    await audit(admin, guardian.id, body.enabled ? "RECOVERY_ENABLED" : "RECOVERY_DISABLED", null, "SUCCESS", "recovery");
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_x2_choice") {
    if (body.choice !== "PROTECT" && body.choice !== "DISCLOSE") return error("Choose PROTECT or DISCLOSE.");
    await admin.from("v7_session_state").update({ x2_choice: body.choice, updated_at: new Date().toISOString() }).eq("id", true);
    await audit(admin, guardian.id, "X2_CHOICE_RECORDED", null, body.choice, "x2");
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_star_shield") {
    if (typeof body.complete !== "boolean") return error("Star Shield state is required.");
    await admin.from("v7_session_state").update({ star_shield_complete: body.complete, updated_at: new Date().toISOString() }).eq("id", true);
    await audit(admin, guardian.id, body.complete ? "STAR_SHIELD_COMPLETE" : "STAR_SHIELD_RESET", null, "SUCCESS", "star-shield");
    return NextResponse.json({ ok: true });
  }

  if (body.action === "offline_override") {
    if (typeof body.reason !== "string" || body.reason.trim().length < 3) return error("A reason is required.");
    const timestamp = new Date().toISOString();
    await admin.from("v7_session_state").update({ password_accepted_at: timestamp, password_accepted_by: guardian.id, updated_at: timestamp }).eq("id", true);
    await audit(admin, guardian.id, "OFFLINE_OVERRIDE", null, "SUCCESS", "ivan-status", body.reason.trim());
    return NextResponse.json({ ok: true, timestamp });
  }

  return error("Unknown Guardian action.");
}
