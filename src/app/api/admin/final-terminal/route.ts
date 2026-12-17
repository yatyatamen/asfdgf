import { NextResponse } from "next/server";
import { getGameRuntime } from "@/utils/game/runtime";
import { getGuardianUser } from "@/utils/supabase/guardian";

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  const guardian = await getGuardianUser();
  if (!guardian) return errorResponse("Guardian access required.", 401);

  try {
    const runtime = await getGameRuntime();
    const [{ data: attempts, error: attemptsError }, { data: logs, error: logsError }] =
      await Promise.all([
        runtime.admin
          .from("final_code_attempts")
          .select("succeeded, action_source, created_at")
          .order("created_at", { ascending: false })
          .limit(30),
        runtime.admin
          .from("p12_terminal_log")
          .select("action, result, action_source, occurred_at")
          .order("occurred_at", { ascending: false })
          .limit(50),
      ]);
    if (attemptsError || logsError) {
      return errorResponse("Final terminal activity could not be loaded.", 503);
    }

    return NextResponse.json({
      terminal: {
        gameStatus: runtime.board.game_status,
        gameState: runtime.gameState,
        elapsedSeconds: runtime.elapsedSeconds,
        endedBy: runtime.board.ended_by,
        acceptedCodeType: runtime.board.accepted_code_type,
        endedAt: runtime.board.ended_at,
        x2Choice: runtime.board.x2_choice,
        mirrorRestoreActive: runtime.board.mirror_restore_active,
        mirrorRestoreAuthorized:
          runtime.board.mirror_restore_authorized ?? false,
        systemHoldEnabled: runtime.board.system_hold_enabled,
        systemHoldUsed: runtime.board.system_hold_used,
        p12HoldUntil: runtime.board.p12_hold_until,
      },
      attempts: attempts ?? [],
      logs: logs ?? [],
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse("Final terminal activity could not be loaded.", 503);
  }
}

export async function POST(request: Request) {
  const guardian = await getGuardianUser();
  if (!guardian) return errorResponse("Guardian access required.", 401);
  let body: { action?: unknown };
  try {
    body = (await request.json()) as { action?: unknown };
  } catch {
    return errorResponse("Invalid action request.");
  }
  if (body.action !== "authorize_mirror_restore") {
    return errorResponse(
      "Final-code outcomes must be submitted by the assigned player through the player terminal.",
      409,
    );
  }
  try {
    const runtime = await getGameRuntime();
    if (
      runtime.elapsedSeconds < 2400 ||
      runtime.elapsedSeconds >= 4500 ||
      runtime.gameState !== "ACTIVE"
    ) {
      return errorResponse("MIRROR RESTORE authorization is not available.", 409);
    }
    const { error } = await runtime.admin
      .from("game_board")
      .update({
        mirror_restore_authorized: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);
    if (error) throw error;
    await runtime.admin.from("p12_terminal_log").insert({
      occurred_at: new Date().toISOString(),
      action: "mirror_restore_authorized",
      result: "AUTHORIZED",
      action_source: "guardian:g3",
    });
    return NextResponse.json({ ok: true });
  } catch {
    return errorResponse("MIRROR RESTORE authorization could not be recorded.", 503);
  }
}
