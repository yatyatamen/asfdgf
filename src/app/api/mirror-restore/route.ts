import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPlayerAccount } from "@/utils/supabase/player";
import { getGameRuntime } from "@/utils/game/runtime";
import { normalizeFinalCode } from "@/utils/game/final-code";

const MAX_ATTEMPTS_PER_WINDOW = 20;

function safeCodeEquals(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function isInsider(userId: string, startedAt: string | null) {
  if (!startedAt) return false;
  const { data, error } = await createAdminClient()
    .from("secret_role_assignments")
    .select("x1_user_id, x2_user_id")
    .eq("id", true)
    .eq("game_started_at", startedAt)
    .eq("assignment_locked", true)
    .maybeSingle();
  if (error) throw new Error("Player eligibility could not be verified.");
  return data?.x1_user_id === userId || data?.x2_user_id === userId;
}

export async function GET() {
  try {
    const player = await getPlayerAccount();
    if (!player) {
      return NextResponse.json(
        { error: "Authenticated player access is required." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const runtime = await getGameRuntime();
    if (await isInsider(player.user.id, runtime.board.game_started_at)) {
      return NextResponse.json(
        { open: false },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({
      open: runtime.elapsedSeconds >= 2400 &&
        runtime.elapsedSeconds < 4500 &&
        runtime.gameState === "ACTIVE" &&
        runtime.board.game_status === "ACTIVE" &&
        runtime.board.ended_by === null &&
        runtime.board.mirror_restore_authorized === true &&
        runtime.board.mirror_restore_active !== true,
      accepted: Boolean(runtime.board.mirror_restore_active),
      gameEnded: runtime.board.ended_by !== null || runtime.gameState === "COMPLETED",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { open: false, error: "Archive restoration is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(request: Request) {
  const player = await getPlayerAccount();
  if (!player) {
    return NextResponse.json(
      { accepted: false, message: "No matching authorization." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  let submittedCode: unknown;
  try {
    const body = (await request.json()) as { code?: unknown };
    submittedCode = body.code;
  } catch {
    return NextResponse.json({ accepted: false, message: "Invalid submission." }, { status: 400 });
  }
  if (typeof submittedCode !== "string" || submittedCode.length > 200) {
    return NextResponse.json({ accepted: false, message: "Invalid submission." }, { status: 400 });
  }

  let runtime: Awaited<ReturnType<typeof getGameRuntime>>;
  try {
    runtime = await getGameRuntime();
    if (await isInsider(player.user.id, runtime.board.game_started_at)) {
      return NextResponse.json(
        { accepted: false, message: "No matching authorization." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  } catch {
    return NextResponse.json(
      { accepted: false, message: "The archive restoration could not be processed." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const admin = createAdminClient();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    return NextResponse.json(
      { accepted: false, message: "The archive restoration could not be processed." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress =
    request.headers.get("x-real-ip") ?? forwardedFor?.split(",")[0]?.trim() ?? "unknown";
  const ipHash = createHmac("sha256", serviceRoleKey).update(ipAddress).digest("hex");
  const { data: attemptCount, error: rateError } = await admin.rpc(
    "consume_final_code_attempt",
    { p_ip_hash: ipHash },
  );
  if (rateError) {
    return NextResponse.json(
      { accepted: false, message: "The archive restoration could not be processed." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (Number(attemptCount) > MAX_ATTEMPTS_PER_WINDOW) {
    return NextResponse.json({
      accepted: false,
      message: "No matching authorization. Check the records and try again.",
    });
  }

  const expected = process.env.MIRROR_RESTORE_EXPECTED_CODE;
  if (!expected) {
    return NextResponse.json(
      { accepted: false, message: "Archive restoration is temporarily unavailable." },
      { status: 503 },
    );
  }

  const normalizedSubmitted = normalizeFinalCode(submittedCode);
  const normalizedExpected = normalizeFinalCode(expected);
  if (!normalizedExpected || !safeCodeEquals(normalizedSubmitted, normalizedExpected)) {
    const { error } = await admin.from("final_code_attempts").insert({ succeeded: false });
    if (error) {
      return NextResponse.json(
        { accepted: false, message: "The archive restoration could not be processed." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({
      accepted: false,
      message: "No matching authorization. Check the records and try again.",
    });
  }

  const { data, error } = await admin.rpc("activate_mirror_restore_secure", {
    p_user_id: player.user.id,
  });
  if (error) {
    return NextResponse.json(
      { accepted: false, message: "The archive restoration could not be processed." },
      { status: 503 },
    );
  }
  if (!data?.accepted) {
    return NextResponse.json({
      accepted: false,
      message: "No matching authorization. Check the records and try again.",
    });
  }
  return NextResponse.json({
    accepted: true,
    message: "Original archive restoration accepted.",
  });
}
