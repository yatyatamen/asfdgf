import { connection, NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

export async function POST(request: NextRequest) {
  await connection();
  const body = await request.json().catch(() => ({}));
  const action = typeof body.action === "string" ? body.action : "";
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const admin = createAdminClient();

  const { data: state } = await admin
    .from("evergreen_game_state")
    .select("status,ended_at,star_shield_active")
    .eq("id", true)
    .single();
  await admin.rpc("evergreen_expire_game");
  const { data: fresh } = await admin
    .from("evergreen_game_state")
    .select("status,ended_at,star_shield_active")
    .eq("id", true)
    .single();
  const current = fresh ?? state;
  if (current?.ended_at) {
    return NextResponse.json({ ok: false, result: "GAME_ENDED" });
  }

  if (action === "x12") {
    if (current?.star_shield_active) {
      return NextResponse.json({
        ok: false,
        result: "STAR_SHIELD_BLOCK",
      });
    }
    const expected = (process.env.X12_EXPECTED_CODE || "HTW-KEEP-1210-2347").trim().toUpperCase();
    if (code !== expected) return NextResponse.json({ ok: false, result: "INVALID_CODE" });
    const { data } = await admin.rpc("evergreen_end_game", { p_winner: "INSIDERS" });
    return NextResponse.json(data?.ok
      ? { ok: true, result: "INSIDERS_WIN", winner: "INSIDERS" }
      : { ok: false, result: data?.reason === "GAME_ENDED" ? "GAME_ENDED" : "X12_BLOCKED" });
  }

  if (action === "p12") {
    const expected = (process.env.P12_EXPECTED_CODE || "KEEP-THE-LIGHT-ON").trim().toUpperCase();
    if (code !== expected) return NextResponse.json({ ok: false, result: "INVALID_CODE" });
    const { data } = await admin.rpc("evergreen_end_game", { p_winner: "STAR SQUAD" });
    return NextResponse.json(data?.ok
      ? { ok: true, result: "STAR_SQUAD_WIN", winner: "STAR SQUAD" }
      : { ok: false, result: "GAME_ENDED" });
  }

  if (action === "shield") {
    if (current?.star_shield_active) {
      return NextResponse.json({ ok: false, result: "ALREADY_ACTIVE" });
    }
    const configured = process.env.STAR_SHIELD_ACTIVATION_CODE;
    if (!configured) return NextResponse.json({ ok: false, result: "SHIELD_CODE_NOT_CONFIGURED" }, { status: 503 });
    if (code !== configured.trim().toUpperCase()) {
      return NextResponse.json({ ok: false, result: "INVALID_ACTIVATION" });
    }
    const { data } = await admin.rpc("evergreen_activate_shield");
    return NextResponse.json(data?.ok
      ? { ok: true, result: "SHIELD_ACTIVE" }
      : { ok: false, result: data?.reason === "ALREADY_ACTIVE" ? "ALREADY_ACTIVE" : "GAME_ENDED" });
  }

  return NextResponse.json({ ok: false, result: "INVALID_ACTION" }, { status: 400 });
}
