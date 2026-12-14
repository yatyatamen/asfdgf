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
          .select("action, result, action_source, occurred_at, details")
          .order("occurred_at", { ascending: false })
          .limit(50),
      ]);
    if (attemptsError || logsError) {
      return errorResponse("P12 and sabotage activity could not be loaded.", 503);
    }

    return NextResponse.json({
      terminal: {
        gameStatus: runtime.board.game_status,
        gameState: runtime.gameState,
        elapsedSeconds: runtime.elapsedSeconds,
        p12Status: runtime.board.p12_status,
        acceptedAt: runtime.board.p12_accepted_at,
        actionSource: runtime.board.p12_action_source,
        x1HoldUsed: runtime.board.x1_hold_used,
        x1HoldAvailable: runtime.board.x1_hold_available,
        holdExpiresAt: runtime.board.hold_expires_at,
        x2Choice: runtime.board.x2_choice,
        x2FinalLockActive: runtime.board.x2_final_lock_active,
        x2FinalLockAvailable: runtime.board.x2_final_lock_available,
        lockUntil: runtime.board.lock_until,
        sabotageChain: runtime.board.x_sabotage_chain,
      },
      attempts: attempts ?? [],
      logs: logs ?? [],
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse("P12 activity could not be loaded.", 503);
  }
}

export async function POST(request: Request) {
  const guardian = await getGuardianUser();
  if (!guardian) return errorResponse("Guardian access required.", 401);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return errorResponse("Invalid final terminal action.");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return errorResponse("Invalid final terminal action.");
  }

  try {
    const runtime = await getGameRuntime();
    if (body.action === "record_paper_p12") {
      const { data, error } = await runtime.admin.rpc("guardian_submit_p12", {
        p_succeeded: true,
        p_action_source: "paper",
      });
      if (error) return errorResponse("Paper P12 result could not be recorded.", 503);
      if (!data?.accepted) {
        return errorResponse(data?.error ?? "Paper P12 result was not accepted.", 409);
      }
      return NextResponse.json(
        { ok: true, acceptedAt: data.acceptedAt },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const action = body.action;
    const validActions = [
      "record_x2_choice",
      "activate_x1_hold",
      "activate_x2_final_lock",
      "x2_override",
    ];
    if (typeof action !== "string" || !validActions.includes(action)) {
      return errorResponse("Unknown final terminal action.", 404);
    }
    if (action === "record_x2_choice" && body.choice !== "LOYAL" && body.choice !== "OTHER") {
      return errorResponse("Record the physical X2 choice.");
    }

    const { data, error } = await runtime.admin.rpc("guardian_control_final_terminal", {
      p_action: action,
      p_choice: action === "record_x2_choice" ? body.choice : null,
      p_guardian_id: guardian.id,
    });
    if (error) return errorResponse(error.message || "Final terminal action failed.", 409);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse("Final terminal action could not be processed.", 503);
  }
}
