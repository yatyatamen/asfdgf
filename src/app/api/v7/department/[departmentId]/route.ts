import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPlayerAccount } from "@/utils/supabase/player";
import { isV7Department, V7_MAIN_CLUE_IDS } from "@/utils/v7/constants";

export async function GET(
  _request: Request,
  context: { params: Promise<{ departmentId: string }> },
) {
  const player = await getPlayerAccount();
  if (!player) return NextResponse.json({ error: "Authenticated player access is required." }, { status: 401 });

  const { departmentId } = await context.params;
  if (!isV7Department(departmentId) || player.profile.department !== departmentId) {
    return NextResponse.json({ error: "Department route access denied." }, { status: 403 });
  }

  const admin = createAdminClient();
  const [{ data: route }, { data: releases }, { data: note }] = await Promise.all([
    admin.from("v7_departments").select("id,name_en,name_zh,route_state").eq("id", departmentId).maybeSingle(),
    admin.from("v7_clue_releases").select("clue_id,released_at").eq("department", departmentId).order("released_at"),
    admin.from("v7_team_notes").select("note,updated_at").eq("department", departmentId).maybeSingle(),
  ]);

  const releasedIds = new Set((releases ?? []).map((release) => release.clue_id));
  const clues = V7_MAIN_CLUE_IDS[departmentId].map((id) => ({
    id,
    released: releasedIds.has(id),
  }));

  return NextResponse.json({
    route,
    clues,
    nextClueId: clues.find((clue) => !clue.released)?.id ?? null,
    teamNote: note?.note ?? "",
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ departmentId: string }> },
) {
  const player = await getPlayerAccount();
  if (!player) return NextResponse.json({ error: "Authenticated player access is required." }, { status: 401 });
  const { departmentId } = await context.params;
  if (!isV7Department(departmentId) || player.profile.department !== departmentId) {
    return NextResponse.json({ error: "Department route access denied." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as { note?: unknown } | null;
  if (!body || typeof body.note !== "string" || body.note.length > 500) {
    return NextResponse.json({ error: "The private team note must be 500 characters or fewer." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin.from("v7_team_notes").upsert({
    department: departmentId,
    note: body.note.trim(),
    updated_by: player.user.id,
    updated_at: new Date().toISOString(),
  });
  if (error) return NextResponse.json({ error: "The team note could not be saved." }, { status: 503 });
  return NextResponse.json({ saved: true });
}
