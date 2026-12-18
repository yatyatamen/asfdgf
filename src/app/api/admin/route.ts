import { NextResponse } from "next/server";
import { getGuardianUser } from "@/utils/supabase/guardian";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  getGameRuntime,
} from "@/utils/game/runtime";
import {
  EVENT_RELEASE_MINUTES,
  EVENT_TITLES_EN,
  type EventCode,
  isEventCode,
} from "@/utils/game/event-schedule";
import {
  containsPrivateClueReference,
  formatAnnouncement,
  hasStructuredAnnouncement,
} from "@/utils/game/announcement";
import { PUBLIC_EVENT_GUIDE } from "@/utils/game/public-event-guide";
import {
  STATUS_VARIABLES,
} from "@/utils/game/status-variables";

type EventAnnouncement = {
  event_code: string | null;
  release_minute: number | null;
  title_en: string;
  title_zh: string;
  body_en: string;
  body_zh: string;
  released_at?: string | null;
  manual_release?: boolean;
};

const EVENT_TITLE_MAX_LENGTH = 320;
const EVENT_BODY_MAX_LENGTH = 10_000;

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function validText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function getIncompleteEventCodes(events: EventAnnouncement[] | null) {
  const eventsByCode = new Map(
    (events ?? [])
      .filter((event) => isEventCode(event.event_code))
      .map((event) => [event.event_code, event]),
  );

  return (Object.keys(EVENT_RELEASE_MINUTES) as EventCode[]).filter((eventCode) => {
    const event = eventsByCode.get(eventCode);
    const expectedReleaseMinute = eventCode === "E18"
      ? null
      : EVENT_RELEASE_MINUTES[eventCode];

    return (
      !event ||
      event.release_minute !== expectedReleaseMinute ||
      event.title_en !== EVENT_TITLES_EN[eventCode] ||
      !validText(event.title_en, EVENT_TITLE_MAX_LENGTH) ||
      !validText(event.title_zh, EVENT_TITLE_MAX_LENGTH) ||
      !validText(event.body_en, EVENT_BODY_MAX_LENGTH) ||
      !validText(event.body_zh, EVENT_BODY_MAX_LENGTH) ||
      !hasStructuredAnnouncement(event.body_en, "en") ||
      !hasStructuredAnnouncement(event.body_zh, "zh")
    );
  });
}

function formatPublicEventBody(eventCode: EventCode, language: "en" | "zh") {
  const guide = PUBLIC_EVENT_GUIDE[eventCode];
  const makePublic = (text: string) =>
    text.replace(/\bC[\s-]*31\b/gi, "private instruction");

  return formatAnnouncement(
    {
      situation: makePublic(guide.announcement[language]),
      investigationFocus: makePublic(guide.playerExperience[language]),
      departmentCoordination: makePublic(guide.playerActions[language]),
      objective: makePublic(guide.followUp[language]),
    },
    language,
  );
}

async function prepareCanonicalEventSchedule(
  admin: ReturnType<typeof createAdminClient>,
) {
  const eventCodes = Object.keys(PUBLIC_EVENT_GUIDE) as EventCode[];
  const { data: existingEvents, error: existingError } = await admin
    .from("events")
    .select("event_code")
    .in("event_code", eventCodes);
  if (existingError) return existingError;

  const existingCodes = new Set((existingEvents ?? []).map((event) => event.event_code));
  const scheduledAtBase = Date.now();
  const results = await Promise.all(
    eventCodes.map((eventCode) => {
      const guide = PUBLIC_EVENT_GUIDE[eventCode];
      const releaseMinute = eventCode === "E18" ? null : guide.releaseMinute;
      const scheduledMinute = eventCode === "E18" ? 76 : guide.releaseMinute;
      const eventData = {
        event_code: eventCode,
        release_minute: releaseMinute,
        title_en: guide.titleEn,
        title_zh: guide.titleZh,
        body_en: formatPublicEventBody(eventCode, "en"),
        body_zh: formatPublicEventBody(eventCode, "zh"),
        scheduled_at: new Date(
          scheduledAtBase + scheduledMinute * 60_000,
        ).toISOString(),
        published_at: null,
        released_at: null,
        manual_release: false,
        release_reason: null,
        released_by: null,
        paused: false,
      };

      return existingCodes.has(eventCode)
        ? admin.from("events").update(eventData).eq("event_code", eventCode)
        : admin.from("events").insert(eventData);
    }),
  );

  return results.find((result) => result.error)?.error ?? null;
}

async function writeAudit(
  admin: ReturnType<typeof createAdminClient>,
  guardianId: string,
  action: string,
  details: Record<string, unknown> = {},
) {
  const { error } = await admin.from("admin_action_history").insert({
    guardian_user_id: guardianId,
    action,
    details,
  });
  if (error) throw new Error("Action completed but its audit record could not be saved.");
}

export async function GET() {
  const guardian = await getGuardianUser();
  if (!guardian) return errorResponse("Guardian access required.", 401);

  const runtime = await getGameRuntime();

  return NextResponse.json(
    {
      board: {
        game_state: runtime.gameState,
        elapsed_seconds: runtime.elapsedSeconds,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const guardian = await getGuardianUser();
  if (!guardian) return errorResponse("Guardian access required.", 401);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return errorResponse("Invalid action request.");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return errorResponse("Invalid action request.");
  }

  if (typeof body.action !== "string") return errorResponse("Action is required.");

  const runtime = await getGameRuntime();
  const admin = runtime.admin;
  const board = runtime.board;

  const gameActions: Record<string, string> = {
    start_game: "start",
    restart_game: "start",
    pause_game: "pause",
    resume_game: "resume",
    reset_game: "reset",
    stop_game: "stop",
  };
  const gameControlAction =
    typeof body.action === "string" &&
    Object.prototype.hasOwnProperty.call(gameActions, body.action)
      ? gameActions[body.action]
      : null;
  if (typeof body.action === "string" && gameControlAction) {
    const restartingCompletedGame = body.action === "restart_game";
    if (restartingCompletedGame && runtime.gameState !== "COMPLETED") {
      return errorResponse("Only a completed operation can be restarted.", 409);
    }

    if (body.action === "start_game" || restartingCompletedGame) {
      const preparationError = await prepareCanonicalEventSchedule(admin);
      if (preparationError) {
        console.error("Canonical event schedule preparation failed.", {
          code: preparationError.code,
          message: preparationError.message,
          details: preparationError.details,
          hint: preparationError.hint,
        });
        const diagnostic = [preparationError.code, preparationError.message]
          .filter(Boolean)
          .join(": ");
        return errorResponse(
          `The built-in bilingual event schedule could not be prepared. ${diagnostic}`,
          503,
        );
      }

      const { data: eventCopies, error: eventCopiesError } = await admin
        .from("events")
        .select("event_code, release_minute, title_en, title_zh, body_en, body_zh");
      if (eventCopiesError) return errorResponse("Event schedule could not be checked.", 503);
      const incompleteEventCodes = getIncompleteEventCodes(eventCopies);
      if (incompleteEventCodes.length > 0) {
        return errorResponse(
          `The built-in event schedule is incomplete (${incompleteEventCodes.join(", ")}); starting was blocked.`,
          409,
        );
      }
    }

    if (restartingCompletedGame) {
      const { error: resetError } = await admin.rpc("guardian_control_game", {
        p_action: "reset",
      });
      if (resetError) {
        return errorResponse(resetError.message || "The completed operation could not be reset.", 409);
      }
      await writeAudit(admin, guardian.id, "game_reset");
    }

    const { data, error } = await admin.rpc("guardian_control_game", {
      p_action: gameControlAction,
    });
    if (error) {
      return errorResponse(error.message || "Game control could not be completed.", 409);
    }

    const auditActions: Record<string, string> = {
      start_game: "game_started",
      restart_game: "game_started",
      pause_game: "game_paused",
      resume_game: "game_resumed",
      reset_game: "game_reset",
      stop_game: "game_stopped",
    };
    const auditAction = auditActions[body.action];
    await writeAudit(admin, guardian.id, auditAction);
    return NextResponse.json({ ok: true, result: data });
  }

  if (body.action === "end_game") {
    const { data, error } = await admin.rpc("guardian_end_game");
    if (error) return errorResponse(error.message || "Operation could not be ended.", 409);
    await writeAudit(admin, guardian.id, "game_ended");
    return NextResponse.json({ ok: true, result: data });
  }

  if (body.action === "update_status") {
    const statuses = body.statuses;
    if (!statuses || typeof statuses !== "object" || Array.isArray(statuses)) {
      return errorResponse("Exactly four status values are required.");
    }
    if (!validText(body.reason, 300)) {
      return errorResponse("Enter the script or operational reason for this status change.");
    }
    const values = statuses as Record<string, unknown>;
    if (
      Object.keys(values).length !== STATUS_VARIABLES.length ||
      STATUS_VARIABLES.some(({ key }) => !Object.prototype.hasOwnProperty.call(values, key))
    ) {
      return errorResponse("Exactly these four status values are supported.");
    }
    for (const { key } of STATUS_VARIABLES) {
      const value = values[key];
      if (
        value !== null &&
        (typeof value !== "string" || value.trim().length === 0 || value.length > 40)
      ) {
        return errorResponse("Each status value must be 40 characters or fewer.");
      }
      if (containsPrivateClueReference(value)) {
        return errorResponse("Private role-material references cannot be placed on public status.");
      }
    }
    if (!validText(body.operationStatusEn, 100) || !validText(body.operationStatusZh, 100)) {
      return errorResponse("Operation status must be provided in both languages.");
    }
    if (
      containsPrivateClueReference(body.operationStatusEn) ||
      containsPrivateClueReference(body.operationStatusZh)
    ) {
      return errorResponse("Private role-material references cannot be placed on public status.");
    }
    const { error } = await admin.rpc("guardian_update_status", {
      p_statuses: values,
      p_operation_status_en: body.operationStatusEn.trim(),
      p_operation_status_zh: body.operationStatusZh.trim(),
      p_reason: body.reason.trim(),
      p_guardian_id: guardian.id,
    });
    if (error) return errorResponse("Status values could not be updated.", 503);
    await writeAudit(admin, guardian.id, "status_updated", {
      statuses: values,
      operationStatusEn: body.operationStatusEn.trim(),
      operationStatusZh: body.operationStatusZh.trim(),
      reason: body.reason.trim(),
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "schedule_status_change") {
    return errorResponse(
      "Automatic status changes are disabled until a producer-approved signed change table is configured.",
      409,
    );
  }

  if (body.action === "complete_timeline_action") {
    const actionCode = body.actionCode;
    if (
      actionCode !== "C24_STAR_TAG_DISPLAY" &&
      actionCode !== "C32_PHYSICAL_RELEASE"
    ) {
      return errorResponse("Choose a scheduled physical action.");
    }
    const { data: completedAt, error } = await admin.rpc(
      "guardian_complete_timeline_action",
      { p_action_code: actionCode, p_guardian_id: guardian.id },
    );
    if (error) return errorResponse(error.message || "Physical action could not be recorded.", 409);
    return NextResponse.json({ ok: true, completedAt });
  }

  if (body.action === "save_event") {
    const eventCode = body.eventCode;
    const releaseMinute = body.releaseMinute;
    if (
      !isEventCode(eventCode) ||
      releaseMinute !== EVENT_RELEASE_MINUTES[eventCode] ||
      !validText(body.titleEn, EVENT_TITLE_MAX_LENGTH) ||
      body.titleEn.trim() !== EVENT_TITLES_EN[eventCode] ||
      !validText(body.titleZh, EVENT_TITLE_MAX_LENGTH) ||
      !validText(body.bodyEn, EVENT_BODY_MAX_LENGTH) ||
      !validText(body.bodyZh, EVENT_BODY_MAX_LENGTH) ||
      !hasStructuredAnnouncement(body.bodyEn, "en") ||
      !hasStructuredAnnouncement(body.bodyZh, "zh") ||
      [body.titleEn, body.titleZh, body.bodyEn, body.bodyZh].some(
        containsPrivateClueReference,
      )
    ) {
      return errorResponse(
        "Provide the fixed event schedule and bilingual titles with all four required announcement sections.",
      );
    }

    const canonicalReleaseMinute = EVENT_RELEASE_MINUTES[eventCode];
    const { data: existing, error: existingError } = await admin
      .from("events")
      .select("release_minute, released_at")
      .eq("event_code", eventCode)
      .maybeSingle();
    if (existingError) return errorResponse("Event could not be checked.", 503);
    if (existing?.released_at) {
      return errorResponse("A released event cannot be edited.", 409);
    }
    if (
      existing &&
      board.game_started_at &&
      (existing.release_minute ?? 0) * 60 <= runtime.elapsedSeconds
    ) {
      return errorResponse("A released event cannot be edited.", 409);
    }

    const scheduleOffset = canonicalReleaseMinute * 60_000;
    const scheduledAt = board.game_started_at
      ? new Date(Date.parse(board.game_started_at) + scheduleOffset).toISOString()
      : new Date(Date.now() + scheduleOffset).toISOString();
    const eventData = {
      event_code: eventCode,
      release_minute: canonicalReleaseMinute,
      title_en: body.titleEn.trim(),
      title_zh: body.titleZh.trim(),
      body_en: body.bodyEn.trim(),
      body_zh: body.bodyZh.trim(),
      scheduled_at: scheduledAt,
      published_at: null,
      released_at: null,
      manual_release: false,
      release_reason: null,
      released_by: null,
      paused: false,
    };
    const query = existing
      ? admin.from("events").update(eventData).eq("event_code", eventCode)
      : admin.from("events").insert(eventData);
    const { error } = await query;
    if (error) return errorResponse("Event could not be saved.", 503);
    await writeAudit(admin, guardian.id, "event_saved", {
      eventCode,
      releaseMinute: canonicalReleaseMinute,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "review_clue") {
    if (
      typeof body.id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(body.id) ||
      (body.status !== "APPROVED" && body.status !== "REJECTED")
    ) {
      return errorResponse("A clue and review decision are required.");
    }
    const { error } = await admin
      .from("shared_clue_submissions")
      .update({ status: body.status, reviewed_at: new Date().toISOString() })
      .eq("id", body.id)
      .eq("status", "PENDING");
    if (error) return errorResponse("Clue note could not be reviewed.", 503);
    await writeAudit(admin, guardian.id, "clue_reviewed", {
      clueId: body.id,
      status: body.status,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_shared_clues") {
    if (typeof body.enabled !== "boolean") return errorResponse("Shared Clues state is required.");
    const { error } = await admin
      .from("guardian_controls")
      .update({ shared_clues_enabled: body.enabled, updated_at: new Date().toISOString() })
      .eq("id", true);
    if (error) return errorResponse("Shared Clues access could not be updated.", 503);
    await writeAudit(admin, guardian.id, body.enabled ? "shared_clues_opened" : "shared_clues_closed");
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_warning_light_enabled") {
    if (typeof body.enabled !== "boolean") {
      return errorResponse("Warning-light state is required.");
    }
    const { error } = await admin
      .from("guardian_controls")
      .update({
        warning_light_enabled: body.enabled,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);
    if (error) return errorResponse("Warning-light setting could not be updated.", 503);
    await writeAudit(admin, guardian.id, body.enabled ? "warning_light_enabled" : "warning_light_disabled");
    return NextResponse.json({ ok: true });
  }

  if (body.action === "trigger_warning_light") {
    if (runtime.gameState !== "ACTIVE") {
      return errorResponse("A warning light can only be triggered during an active operation.", 409);
    }
    const { data: controls, error: controlsError } = await admin
      .from("guardian_controls")
      .select("warning_light_enabled")
      .eq("id", true)
      .single();
    if (controlsError) return errorResponse("Warning-light setting could not be checked.", 503);
    if (!controls.warning_light_enabled) {
      return errorResponse("Enable the warning light before triggering it.", 409);
    }

    const triggeredAt = new Date().toISOString();
    const { error } = await admin
      .from("guardian_controls")
      .update({ warning_light_triggered_at: triggeredAt, updated_at: triggeredAt })
      .eq("id", true);
    if (error) return errorResponse("Warning light could not be triggered.", 503);
    await writeAudit(admin, guardian.id, "warning_light_triggered", { triggeredAt });
    return NextResponse.json({ ok: true, triggeredAt });
  }

  return errorResponse("Unknown Guardian action.");
}
