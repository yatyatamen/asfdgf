import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPlayerAccount } from "@/utils/supabase/player";
import { getGameRuntime } from "@/utils/game/runtime";
import { normalizeFinalCode } from "@/utils/game/final-code";

function safeCodeEquals(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export async function GET() {
  try {
    const runtime = await getGameRuntime();
    return NextResponse.json({
      open: runtime.elapsedSeconds >= 2400 &&
        runtime.elapsedSeconds < 4500 &&
        runtime.gameState === "ACTIVE" &&
        runtime.board.game_status === "ACTIVE" &&
        runtime.board.ended_by === null &&
        !runtime.board.star_shield_activated,
      activated: Boolean(runtime.board.star_shield_activated),
      gameEnded: runtime.board.ended_by !== null || runtime.gameState === "COMPLETED",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { open: false, error: "STAR SHIELD availability is temporarily unavailable." },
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

  const expected = process.env.STAR_SHIELD_EXPECTED_CODE;
  if (!expected) {
    return NextResponse.json(
      { accepted: false, message: "STAR SHIELD is temporarily unavailable." },
      { status: 503 },
    );
  }

  const normalizedSubmitted = normalizeFinalCode(submittedCode);
  const normalizedExpected = normalizeFinalCode(expected);
  if (!normalizedExpected || !safeCodeEquals(normalizedSubmitted, normalizedExpected)) {
    return NextResponse.json({
      accepted: false,
      message: "No matching authorization. Check the records and try again.",
    });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("activate_star_shield_secure", {
    p_user_id: player.user.id,
  });
  if (error) {
    return NextResponse.json(
      { accepted: false, message: "STAR SHIELD could not be processed." },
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
    message: "STAR SHIELD ACTIVATED — Executive interference has been neutralized. The investigation remains active.",
  });
}
