import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  createFinalAuthorizationSession,
  FINAL_AUTHORIZATION_COOKIE,
  FINAL_AUTHORIZATION_SESSION_SECONDS,
} from "@/utils/game/final-authorization-session";
import { normalizeFinalCode } from "@/utils/game/final-code";
import {
  FINAL_CODE_RELEASE_SECONDS,
  getGameRuntime,
} from "@/utils/game/runtime";
import { getPlayerAccount } from "@/utils/supabase/player";
const MAX_ATTEMPTS_PER_WINDOW = 20;

function safeCodeEquals(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function getCodeAvailability() {
  const runtime = await getGameRuntime();
  const gameEnded =
    runtime.board.ended_by !== null ||
    runtime.board.game_status === "ENDED" ||
    runtime.gameState === "COMPLETED";
  return {
    open:
      runtime.board.game_started_at !== null &&
      runtime.gameState === "ACTIVE" &&
      runtime.board.game_status === "ACTIVE" &&
      !gameEnded &&
      runtime.elapsedSeconds >= FINAL_CODE_RELEASE_SECONDS &&
      runtime.elapsedSeconds < 4500,
    gameEnded,
  };
}

export async function GET() {
  const player = await getPlayerAccount();
  if (!player) {
    return NextResponse.json(
      { error: "Authenticated player access is required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const availability = await getCodeAvailability();
    return NextResponse.json(availability, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      {
        open: false,
        error: "Final Code availability is temporarily unavailable. / 最終核准暫時未能顯示。",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(request: Request) {
  const player = await getPlayerAccount();
  if (!player) {
    return NextResponse.json(
      { succeeded: false, message: "No matching authorization. Check the records and try again." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  let submittedCode: unknown;
  try {
    const body = (await request.json()) as { code?: unknown };
    submittedCode = body.code;
  } catch {
    return NextResponse.json({ error: "Invalid submission. / 提交資料無效。" }, { status: 400 });
  }

  if (typeof submittedCode !== "string" || submittedCode.length > 200) {
    return NextResponse.json({ error: "Invalid submission. / 提交資料無效。" }, { status: 400 });
  }

  let availability: { open: boolean; gameEnded: boolean };
  try {
    availability = await getCodeAvailability();
  } catch {
    return NextResponse.json(
      {
        error: "Final Code availability is temporarily unavailable. / 最終核准暫時未能顯示。",
      },
      { status: 503 },
    );
  }

  if (!availability.open) {
    return NextResponse.json(
      {
        open: false,
        gameEnded: availability.gameEnded,
        reason: availability.gameEnded ? "GAME_ALREADY_ENDED" : "NOT_AVAILABLE",
        message: "No matching authorization. Check the records and try again.",
      },
      { status: 403 },
    );
  }

  const p12ExpectedCode = process.env.P12_EXPECTED_CODE;
  const x12ExpectedCode = process.env.X12_EXPECTED_CODE;
  if (!p12ExpectedCode || !x12ExpectedCode) {
    return NextResponse.json(
      { error: "Final authorization is temporarily unavailable." },
      { status: 503 },
    );
  }
  const normalizedP12 = normalizeFinalCode(p12ExpectedCode);
  const normalizedX12 = normalizeFinalCode(x12ExpectedCode);
  if (
    !normalizedP12 ||
    !normalizedX12 ||
    normalizedP12 === normalizedX12
  ) {
    return NextResponse.json(
      { error: "Final authorization is temporarily unavailable." },
      { status: 503 },
    );
  }

  const admin = createAdminClient();
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress =
    request.headers.get("x-real-ip") ?? forwardedFor?.split(",")[0]?.trim() ?? "unknown";
  const ipHash = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(ipAddress)
    .digest("hex");

  const { data: attemptCount, error: rateError } = await admin.rpc(
    "consume_final_code_attempt",
    { p_ip_hash: ipHash },
  );

  if (rateError) {
    return NextResponse.json(
      { error: "Final authorization is temporarily unavailable." },
      { status: 503 },
    );
  }

  if (Number(attemptCount) > MAX_ATTEMPTS_PER_WINDOW) {
    return NextResponse.json(
      {
        succeeded: false,
        message:
          "No matching authorization. Check the records and try again.",
      },
      { status: 200 },
    );
  }

  const normalizedSubmittedCode = normalizeFinalCode(submittedCode);
  let codeType: "P12" | "X12" | null = null;
  if (safeCodeEquals(normalizedSubmittedCode, normalizedP12)) {
    codeType = "P12";
  } else if (safeCodeEquals(normalizedSubmittedCode, normalizedX12)) {
    codeType = "X12";
  }

  if (!codeType) {
    await admin.from("final_code_attempts").insert({ succeeded: false });
    return NextResponse.json({
      succeeded: false,
      open: true,
      message: "No matching authorization. Check the records and try again.",
    });
  }

  const { data: submission, error: submissionError } = await admin.rpc(
    "submit_final_code_secure",
    { p_code_type: codeType, p_user_id: player.user.id },
  );

  if (submissionError) {
    return NextResponse.json(
      { error: "提交未能記錄，請重試。" },
      { status: 503 },
    );
  }

  const accepted = Boolean(submission?.accepted);
  if (!accepted) {
    await admin.from("final_code_attempts").insert({ succeeded: false });
    return NextResponse.json({
      succeeded: false,
      open: submission?.error !== "GAME_ALREADY_ENDED",
      gameEnded: submission?.error === "GAME_ALREADY_ENDED",
      reason: submission?.error === "GAME_ALREADY_ENDED" ? "GAME_ALREADY_ENDED" : "NO_MATCH",
      message: "No matching authorization. Check the records and try again.",
    });
  }

  const response = NextResponse.json({
    succeeded: accepted,
    ending: submission.endedBy,
    message:
      submission.endedBy === "STAR_SQUAD"
        ? "AUTHORIZATION ACCEPTED"
        : "EXECUTIVE AUTHORIZATION ACCEPTED",
  });

  if (accepted) {
    response.cookies.set(
      FINAL_AUTHORIZATION_COOKIE,
      createFinalAuthorizationSession(),
      {
        httpOnly: true,
        secure: new URL(request.url).protocol === "https:",
        sameSite: "strict",
        path: "/final-success",
        maxAge: FINAL_AUTHORIZATION_SESSION_SECONDS,
      },
    );
  }

  return response;
}
