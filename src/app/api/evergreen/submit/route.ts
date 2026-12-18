import { connection, NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { code as evergreenCode } from "@/utils/evergreen/code";

export async function POST(request: NextRequest) {
  await connection();
  const body = await request.json().catch(() => ({}));
  const action = typeof body.action === "string" ? body.action : "";
  const submittedCode = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ ok: false, result: "SUPABASE_NOT_CONFIGURED" }, { status: 503 });
  }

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

  if (action === "code") {
    if (submittedCode === evergreenCode.p12) {
      const { data } = await admin.rpc("evergreen_end_game", { p_winner: "STAR SQUAD" });
      return NextResponse.json(data?.ok
        ? { ok: true, result: "STAR_SQUAD_WIN", winner: "STAR SQUAD" }
        : { ok: false, result: "GAME_ENDED" });
    }

    if (current?.star_shield_active && submittedCode === evergreenCode.x12) {
      return NextResponse.json({ ok: false, result: "STAR_SHIELD_BLOCK" });
    }

    if (submittedCode === evergreenCode.x12) {
      const { data, error } = await admin.rpc("evergreen_end_game", { p_winner: "INSIDERS" });
      if (error) {
        return NextResponse.json({ ok: false, result: "DATABASE_ERROR" }, { status: 503 });
      }
      if (data?.reason === "STAR_SHIELD_ACTIVE") {
        return NextResponse.json({ ok: false, result: "STAR_SHIELD_BLOCK" });
      }
      return NextResponse.json(data?.ok
        ? { ok: true, result: "INSIDERS_WIN", winner: "INSIDERS" }
        : { ok: false, result: data?.reason === "GAME_ENDED" ? "GAME_ENDED" : "X12_BLOCKED" });
    }

    if (submittedCode === evergreenCode.starShield) {
      if (current?.star_shield_active) {
        return NextResponse.json({ ok: false, result: "ALREADY_ACTIVE" });
      }
      if (!evergreenCode.starShield) {
        return NextResponse.json({ ok: false, result: "SHIELD_CODE_NOT_CONFIGURED" }, { status: 503 });
      }
      const { data } = await admin.rpc("evergreen_activate_shield");
      return NextResponse.json(data?.ok
        ? { ok: true, result: "SHIELD_ACTIVE" }
        : { ok: false, result: data?.reason === "ALREADY_ACTIVE" ? "ALREADY_ACTIVE" : "GAME_ENDED" });
    }

    return NextResponse.json({ ok: false, result: "INVALID_CODE" });
  }

  if (action === "x12") {
    if (current?.star_shield_active) {
      return NextResponse.json({ ok: false, result: "STAR_SHIELD_BLOCK" });
    }
    if (submittedCode !== evergreenCode.x12) return NextResponse.json({ ok: false, result: "INVALID_CODE" });
    const { data, error } = await admin.rpc("evergreen_end_game", { p_winner: "INSIDERS" });
    if (error) {
      return NextResponse.json({ ok: false, result: "DATABASE_ERROR" }, { status: 503 });
    }
    if (data?.reason === "STAR_SHIELD_ACTIVE") {
      return NextResponse.json({ ok: false, result: "STAR_SHIELD_BLOCK" });
    }
    return NextResponse.json(data?.ok
      ? { ok: true, result: "INSIDERS_WIN", winner: "INSIDERS" }
      : { ok: false, result: data?.reason === "GAME_ENDED" ? "GAME_ENDED" : "X12_BLOCKED" });
  }

  if (action === "p12") {
    if (submittedCode !== evergreenCode.p12) return NextResponse.json({ ok: false, result: "INVALID_CODE" });
    const { data } = await admin.rpc("evergreen_end_game", { p_winner: "STAR SQUAD" });
    return NextResponse.json(data?.ok
      ? { ok: true, result: "STAR_SQUAD_WIN", winner: "STAR SQUAD" }
      : { ok: false, result: "GAME_ENDED" });
  }

  if (action === "shield") {
    if (current?.star_shield_active) {
      return NextResponse.json({ ok: false, result: "ALREADY_ACTIVE" });
    }
    if (!evergreenCode.starShield) return NextResponse.json({ ok: false, result: "SHIELD_CODE_NOT_CONFIGURED" }, { status: 503 });
    if (submittedCode !== evergreenCode.starShield) {
      return NextResponse.json({ ok: false, result: "INVALID_ACTIVATION" });
    }
    const { data } = await admin.rpc("evergreen_activate_shield");
    return NextResponse.json(data?.ok
      ? { ok: true, result: "SHIELD_ACTIVE" }
      : { ok: false, result: data?.reason === "ALREADY_ACTIVE" ? "ALREADY_ACTIVE" : "GAME_ENDED" });
  }

  return NextResponse.json({ ok: false, result: "INVALID_ACTION" }, { status: 400 });
}
