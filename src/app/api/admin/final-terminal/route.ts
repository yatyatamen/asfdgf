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
        starShieldActivated: runtime.board.star_shield_activated,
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
    if (body.action === "record_x2_choice") {
      if (typeof body.choice !== "string" ||
          !["STAY", "DEFECT", "NEUTRAL"].includes(body.choice)) {
        return errorResponse("Choose STAY, DEFECT or NEUTRAL.");
      }
      const { data, error } = await runtime.admin.rpc("set_x2_choice_v2", {
        p_choice: body.choice,
        p_guardian_id: guardian.id,
      });
      if (error) return errorResponse(error.message || "X2 choice could not be recorded.", 409);
      return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "record_paper_p12" || body.action === "record_paper_x12") {
      const codeType = body.action === "record_paper_p12" ? "P12" : "X12";
      const { data, error } = await runtime.admin.rpc("submit_final_code_v2", {
        p_code_type: codeType,
        p_action_source: "paper",
      });
      if (error) return errorResponse("Paper result could not be recorded.", 503);
      if (!data?.accepted) {
        return errorResponse("No valid final authorization was accepted.", 409);
      }
      return NextResponse.json(
        { ok: true, endedBy: data.endedBy, acceptedCodeType: data.acceptedCodeType, endedAt: data.endedAt },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    return errorResponse("Unknown final terminal action.", 404);
  } catch {
    return errorResponse("Final terminal action could not be processed.", 503);
  }
}
