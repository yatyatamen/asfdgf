import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPlayerAccount } from "@/utils/supabase/player";
import { normalizeV7Password, verifyV7Password } from "@/utils/v7/password";

const MAX_ATTEMPTS = 5;

export async function GET() {
  const player = await getPlayerAccount();
  if (!player) return NextResponse.json({ error: "Authenticated player access is required." }, { status: 401 });
  const admin = createAdminClient();
  const [{ data: state }, { data: departments }] = await Promise.all([
    admin.from("v7_session_state").select("recovery_enabled,password_accepted_at").eq("id", true).maybeSingle(),
    admin.from("v7_departments").select("route_state"),
  ]);
  const verified = (departments ?? []).filter((item) => item.route_state === "VERIFIED").length === 4;
  return NextResponse.json({
    locked: !state?.recovery_enabled || !verified,
    accepted: Boolean(state?.password_accepted_at),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const player = await getPlayerAccount();
  if (!player) return NextResponse.json({ error: "Authenticated player access is required." }, { status: 401 });

  const body = await request.json().catch(() => null) as { password?: unknown } | null;
  if (!body || typeof body.password !== "string" || normalizeV7Password(body.password).length === 0) {
    return NextResponse.json({ succeeded: false, message: "Reference not accepted. Re-check the four source records." });
  }

  const admin = createAdminClient();
  const [{ data: state }, { data: departments }, { data: attempts }] = await Promise.all([
    admin.from("v7_session_state").select("recovery_enabled,password_accepted_at").eq("id", true).maybeSingle(),
    admin.from("v7_departments").select("route_state"),
    admin.from("v7_password_attempts").select("id").eq("user_id", player.user.id).eq("succeeded", false).gte("attempted_at", new Date(Date.now() - 15 * 60_000).toISOString()),
  ]);
  const verified = (departments ?? []).filter((item) => item.route_state === "VERIFIED").length === 4;
  if (!state?.recovery_enabled || !verified) {
    return NextResponse.json({ succeeded: false, locked: true, message: "Reference not accepted. Re-check the four source records." }, { status: 403 });
  }
  if (state.password_accepted_at) {
    return NextResponse.json({ succeeded: true, alreadyAccepted: true });
  }
  if ((attempts?.length ?? 0) >= MAX_ATTEMPTS) {
    return NextResponse.json({ succeeded: false, message: "Reference not accepted. Re-check the four source records." }, { status: 429 });
  }

  if (!verifyV7Password(body.password)) {
    const forwarded = request.headers.get("x-forwarded-for");
    const ipHash = createHash("sha256").update(forwarded?.split(",")[0]?.trim() || "unknown").digest("hex");
    await admin.from("v7_password_attempts").insert({ user_id: player.user.id, succeeded: false, ip_hash: ipHash });
    return NextResponse.json({ succeeded: false, message: "Reference not accepted. Re-check the four source records." });
  }

  const forwarded = request.headers.get("x-forwarded-for");
  const ipHash = createHash("sha256").update(forwarded?.split(",")[0]?.trim() || "unknown").digest("hex");
  const { data, error } = await admin.rpc("submit_v7_password", { p_user_id: player.user.id, p_ip_hash: ipHash });
  if (error) return NextResponse.json({ error: "The final result could not be recorded." }, { status: 503 });
  if (!data?.accepted) return NextResponse.json({ succeeded: false, locked: true, message: "Reference not accepted. Re-check the four source records." });
  return NextResponse.json({ succeeded: true, alreadyAccepted: data.alreadyAccepted });
}
