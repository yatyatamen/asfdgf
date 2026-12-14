import { NextResponse } from "next/server";
import { X1_MISSIONS, X1_PRIVATE_BRIEFING, X2_IDENTITY_REVELATION, X2_TASKS, C31_PRIVATE_DOCUMENT } from "@/utils/game/secret-role-content";
import { getRestrictedSession } from "@/utils/game/restricted-session";

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function missionStatus(
  elapsedSeconds: number,
  start: number,
  end: number,
  completed: boolean,
) {
  if (completed) return "COMPLETED";
  if (elapsedSeconds < start * 60) return "LOCKED";
  if (elapsedSeconds < end * 60) return "AVAILABLE";
  return "EXPIRED";
}

export async function GET() {
  const session = await getRestrictedSession();
  if (!session) return errorResponse("Restricted access is unavailable.", 401);

  const { admin, gameStartedAt, player, role, assignment, runtime } = session;
  if (!gameStartedAt) {
    return NextResponse.json(
      { accessPending: "GAME_START", elapsedSeconds: 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!session.privateInstructionsDelivered) {
    return NextResponse.json(
      { accessPending: "PRIVATE_DELIVERY", elapsedSeconds: runtime.elapsedSeconds },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const [
    tasksResult,
    mirrorResult,
    decisionResult,
    statusResult,
    verificationsResult,
    messagesResult,
    reportResult,
    missionResult,
    actionsResult,
    deliveryResult,
  ] = await Promise.all([
    admin.from("x2_private_tasks").select("task_id, submitted_at, submission_result, source_ids, completion_status")
      .eq("game_started_at", gameStartedAt).eq("user_id", player.user.id).order("submitted_at"),
    admin.from("executive_mirror_records").select("task_id, mirrored_payload, mirrored_at, status")
      .eq("game_started_at", gameStartedAt).order("mirrored_at"),
    admin.from("x2_decisions").select("choice, delivered_at, deadline_at, submitted_at, status, disclosure_consent, identity_disclosure_consent, x2_confirmed_at")
      .eq("game_started_at", gameStartedAt).eq("user_id", player.user.id).maybeSingle(),
    admin.from("c31_release_status").select("status, verified_at, x2_confirmed_at, public_release_at")
      .eq("id", true).eq("game_started_at", gameStartedAt).maybeSingle(),
    admin.from("x2_verification").select("department, verified_at")
      .eq("game_started_at", gameStartedAt).order("verified_at"),
    admin.from("secret_role_messages").select("id, message_en, message_zh, created_at")
      .eq("game_started_at", gameStartedAt).eq("secret_role", role).order("created_at", { ascending: false }),
    admin.from("x1_personal_reports").select("report, updated_at")
      .eq("game_started_at", gameStartedAt).eq("user_id", player.user.id).maybeSingle(),
    admin.from("x1_mission_records").select("mission_id, completed_at")
      .eq("game_started_at", gameStartedAt).eq("user_id", player.user.id),
    admin.from("x1_action_history").select("action, created_at")
      .eq("game_started_at", gameStartedAt).eq("user_id", player.user.id).order("created_at", { ascending: false }).limit(25),
    admin.from("game_timeline_actions").select("completed_at")
      .eq("action_code", "C31_PRIVATE_INSTRUCTIONS").maybeSingle(),
  ]);
  const failed = [
    tasksResult.error,
    mirrorResult.error,
    decisionResult.error,
    statusResult.error,
    verificationsResult.error,
    messagesResult.error,
    reportResult.error,
    missionResult.error,
    actionsResult.error,
    deliveryResult.error,
  ].find(Boolean);
  if (failed) return errorResponse("Restricted dashboard data could not be loaded.", 503);

  const deliveredAt = decisionResult.data?.delivered_at ?? deliveryResult.data?.completed_at ?? null;
  const mirrors = (mirrorResult.data ?? []).map((record) => ({
    ...record,
    mirrored_payload: record.mirrored_payload as Record<string, unknown>,
  }));
  const privateMessages = messagesResult.data ?? [];
  const tasks = tasksResult.data ?? [];

  if (role === "X1") {
    const missionRecords = new Set((missionResult.data ?? []).map((record) => record.mission_id));
    return NextResponse.json(
      {
        role,
        identity: {
          title: "HTW — EXECUTIVE OPERATIONS",
          subtitle: "LOYAL AGENT CONSOLE",
          classification: "HIGHLY RESTRICTED",
          briefing: X1_PRIVATE_BRIEFING,
        },
        knownTarget: {
          playerId: assignment.x2_player_id,
          department: assignment.x2_department,
          publicRole: assignment.x2_public_role,
        },
        x2EnvelopeDelivered: Boolean(deliveredAt),
        missions: X1_MISSIONS.map((mission) => ({
          id: mission.id,
          title: mission.title,
          status: missionStatus(
            runtime.elapsedSeconds,
            mission.start,
            mission.end,
            missionRecords.has(mission.id),
          ),
        })),
        executiveMirror: mirrors,
        messages: privateMessages,
        personalReport: reportResult.data,
        actionHistory: actionsResult.data ?? [],
        elapsedSeconds: runtime.elapsedSeconds,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const x2Decision = decisionResult.data;
  const decisionWindowRemainingSeconds =
    x2Decision?.status === "OPEN"
      ? Math.max(0, Math.ceil((Date.parse(x2Decision.deadline_at) - Date.now()) / 1000))
      : 0;
  return NextResponse.json(
    {
      role,
      identity: {
        title: "HTW — EXECUTIVE CONTROL",
        subtitle: "INTERNAL RECOVERY LIAISON",
        classification: "RESTRICTED",
        case: "EV-1218",
        revelation: X2_IDENTITY_REVELATION,
      },
      tasks: Object.entries(X2_TASKS).map(([taskId, task]) => ({
        taskId,
        title: task.title,
        unlockMinute: task.unlockMinute,
        closeMinute: task.closeMinute,
        result: task.result,
        sourceOptions: task.sourceOptions,
        submitted: tasks.find((record) => record.task_id === taskId) ?? null,
        status:
          tasks.some((record) => record.task_id === taskId)
            ? "COMPLETED"
            : runtime.elapsedSeconds < task.unlockMinute * 60
              ? "LOCKED"
              : runtime.elapsedSeconds < task.closeMinute * 60
                ? "AVAILABLE"
                : "EXPIRED",
      })),
      mirrors: deliveredAt ? mirrors : [],
      c31Document: deliveredAt ? C31_PRIVATE_DOCUMENT : null,
      decision: x2Decision
        ? {
            choice: x2Decision.choice,
            deliveredAt: x2Decision.delivered_at,
            deadlineAt: x2Decision.deadline_at,
            submittedAt: x2Decision.submitted_at,
            status: x2Decision.status,
            remainingSeconds: decisionWindowRemainingSeconds,
            disclosureConfirmedAt: x2Decision.x2_confirmed_at,
            identityDisclosureConsent: x2Decision.identity_disclosure_consent,
          }
        : null,
      c31Status: statusResult.data?.status ?? "SEALED",
      verificationDepartments: (verificationsResult.data ?? []).map((verification) => ({
        department: verification.department,
        verifiedAt: verification.verified_at,
      })),
      messages: privateMessages,
      elapsedSeconds: runtime.elapsedSeconds,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const session = await getRestrictedSession();
  if (!session) return errorResponse("Restricted access is unavailable.", 401);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return errorResponse("Invalid restricted action.");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return errorResponse("Invalid restricted action.");
  }

  const { admin, gameStartedAt, player, role, runtime } = session;
  if (!gameStartedAt || !session.privateInstructionsDelivered) {
    return errorResponse("Restricted role actions are not available yet.", 409);
  }
  if (body.action === "submit_x2_task") {
    if (
      role !== "X2" ||
      typeof body.taskId !== "string" ||
      typeof body.result !== "string" ||
      !Array.isArray(body.sourceIds) ||
      !body.sourceIds.every((source): source is string => typeof source === "string")
    ) {
      return errorResponse("Invalid X2 task submission.", 403);
    }
    const { data, error } = await admin.rpc("submit_x2_private_task", {
      p_user_id: player.user.id,
      p_task_id: body.taskId,
      p_result: body.result,
      p_source_ids: body.sourceIds,
    });
    if (error) return errorResponse(error.message || "X2 task could not be saved.", 409);
    return NextResponse.json({ ok: true, submittedAt: data }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "submit_x2_decision") {
    if (
      role !== "X2" ||
      !["STAY", "NEUTRAL", "DEFECT"].includes(String(body.choice))
    ) {
      return errorResponse("Invalid X2 decision.", 403);
    }
    const { data, error } = await admin.rpc("submit_x2_decision", {
      p_user_id: player.user.id,
      p_choice: body.choice,
    });
    if (error) return errorResponse(error.message || "X2 decision could not be saved.", 409);
    return NextResponse.json({ ok: true, data }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "confirm_reveal_order") {
    if (
      role !== "X2" ||
      body.confirmation !== "CONFIRM C31 PUBLIC RELEASE"
    ) {
      return errorResponse("Invalid REVEAL ORDER confirmation.", 403);
    }
    const { data, error } = await admin.rpc("confirm_x2_reveal_order", {
      p_user_id: player.user.id,
      p_confirmation: body.confirmation,
    });
    if (error) return errorResponse(error.message || "REVEAL ORDER could not be confirmed.", 409);
    return NextResponse.json({ ok: true, confirmedAt: data }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "save_x1_report") {
    if (role !== "X1" || typeof body.report !== "string" || !body.report.trim() || body.report.length > 2000) {
      return errorResponse("Enter a valid private X1 status report.", 403);
    }
    const { error } = await admin.from("x1_personal_reports").upsert(
      {
        game_started_at: gameStartedAt,
        user_id: player.user.id,
        report: body.report.trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "game_started_at,user_id" },
    );
    if (error) return errorResponse("Private X1 report could not be saved.", 503);
    await admin.from("private_workflow_audit").insert({
      game_started_at: gameStartedAt,
      actor_id: player.user.id,
      action: "x1_private_report_saved",
    });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "complete_x1_mission") {
    if (role !== "X1" || typeof body.missionId !== "string") {
      return errorResponse("Invalid X1 mission action.", 403);
    }
    const mission = X1_MISSIONS.find((item) => item.id === body.missionId);
    if (
      !mission ||
      runtime.elapsedSeconds < mission.start * 60 ||
      runtime.elapsedSeconds >= mission.end * 60
    ) {
      return errorResponse("That X1 mission is locked or expired.", 409);
    }
    const { error } = await admin.from("x1_mission_records").insert({
      game_started_at: gameStartedAt,
      user_id: player.user.id,
      mission_id: mission.id,
    });
    if (error) return errorResponse("X1 mission could not be recorded.", 409);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "record_x1_action") {
    const allowedActions = X1_PRIVATE_BRIEFING.permittedActions;
    if (role !== "X1" || typeof body.actionText !== "string" || !allowedActions.includes(body.actionText as never)) {
      return errorResponse("Choose a permitted X1 action.", 403);
    }
    const { error } = await admin.from("x1_action_history").insert({
      game_started_at: gameStartedAt,
      user_id: player.user.id,
      action: body.actionText,
    });
    if (error) return errorResponse("X1 action could not be recorded.", 503);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "activate_system_hold") {
    if (role !== "X1") {
      return errorResponse("Invalid role for SYSTEM HOLD.", 403);
    }
    const { data, error } = await admin.rpc("activate_system_hold_secure", {
      p_user_id: player.user.id,
    });
    if (error) {
      return errorResponse("SYSTEM HOLD could not be processed.", 503);
    }
    if (!data?.accepted) {
      return errorResponse("SYSTEM HOLD is not available.", 409);
    }
    return NextResponse.json(
      { ok: true, holdUntil: data.holdUntil },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return errorResponse("Unknown restricted action.", 404);
}
