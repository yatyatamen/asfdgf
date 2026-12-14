import { NextResponse } from "next/server";
import { getGuardianUser } from "@/utils/supabase/guardian";
import { createAdminClient } from "@/utils/supabase/admin";
import { recommendEnding } from "@/utils/game/ending";
import {
  FINAL_CODE_RELEASE_SECONDS,
  GAME_DURATION_SECONDS,
  MORSE_SIGNAL_RELEASE_SECONDS,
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

type VoteTally = { A: number; B: number; C: number };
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

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function isInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function validText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function hasPreparedEventSchedule(events: EventAnnouncement[] | null) {
  return (
    (events ?? []).filter(
      (event) =>
        isEventCode(event.event_code) &&
        EVENT_RELEASE_MINUTES[event.event_code] === event.release_minute &&
        EVENT_TITLES_EN[event.event_code] === event.title_en &&
        validText(event.title_en, 160) &&
        validText(event.title_zh, 160) &&
        validText(event.body_en, 5000) &&
        validText(event.body_zh, 5000) &&
        hasStructuredAnnouncement(event.body_en, "en") &&
        hasStructuredAnnouncement(event.body_zh, "zh"),
    ).length === 18
  );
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
      const eventData = {
        event_code: eventCode,
        release_minute: guide.releaseMinute,
        title_en: guide.titleEn,
        title_zh: guide.titleZh,
        body_en: formatPublicEventBody(eventCode, "en"),
        body_zh: formatPublicEventBody(eventCode, "zh"),
        scheduled_at: new Date(
          scheduledAtBase + (guide.releaseMinute ?? GAME_DURATION_SECONDS / 60 + 1) * 60_000,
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

function validTally(value: unknown): value is VoteTally {
  if (!value || typeof value !== "object") return false;
  const tally = value as Record<string, unknown>;
  return (
    isInteger(tally.A, 0, 20) &&
    isInteger(tally.B, 0, 20) &&
    isInteger(tally.C, 0, 20) &&
    tally.A + tally.B + tally.C === 20
  );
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
  const { data: morseSetting, error: morseSettingError } = runtime.board.game_started_at
    ? await runtime.admin
        .from("morse_signal_controls")
        .select("start_seconds")
        .eq("game_started_at", runtime.board.game_started_at)
        .maybeSingle()
    : { data: null, error: null };
  if (morseSettingError) return errorResponse("MORSE-S1 controls could not be loaded.", 503);

  return NextResponse.json(
    {
      board: {
        game_state: runtime.gameState,
        elapsed_seconds: runtime.elapsedSeconds,
        morse_signal_start_seconds:
          morseSetting?.start_seconds ?? MORSE_SIGNAL_RELEASE_SECONDS,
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
      if (!hasPreparedEventSchedule(eventCopies)) {
        return errorResponse("The built-in event schedule is incomplete; starting was blocked.", 409);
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

  if (body.action === "seek_operation_time") {
    if (!isInteger(body.elapsedSeconds, 0, GAME_DURATION_SECONDS)) {
      return errorResponse("Choose an operation time between T+00:00 and T+75:00.");
    }
    if (
      !board.game_started_at ||
      (runtime.gameState !== "ACTIVE" && runtime.gameState !== "PAUSED")
    ) {
      return errorResponse("Operation time can only be advanced during an active or paused operation.", 409);
    }

    const { data, error } = await admin.rpc("guardian_seek_operation_time", {
      p_elapsed_seconds: body.elapsedSeconds,
    });
    if (error) return errorResponse(error.message || "Operation time could not be changed.", 409);
    await writeAudit(admin, guardian.id, "operation_time_advanced", {
      fromSeconds: runtime.elapsedSeconds,
      toSeconds: body.elapsedSeconds,
    });
    return NextResponse.json({ ok: true, elapsedSeconds: data });
  }

  if (body.action === "seek_morse_signal") {
    if (!isInteger(body.startSeconds, 0, GAME_DURATION_SECONDS)) {
      return errorResponse("Choose a MORSE-S1 start time between T+00:00 and T+75:00.");
    }
    if (
      !board.game_started_at ||
      (runtime.gameState !== "ACTIVE" && runtime.gameState !== "PAUSED")
    ) {
      return errorResponse("MORSE-S1 can only be moved during an active or paused operation.", 409);
    }

    const { error } = await admin.from("morse_signal_controls").upsert(
      {
        game_started_at: board.game_started_at,
        start_seconds: body.startSeconds,
        updated_by: guardian.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "game_started_at" },
    );
    if (error) return errorResponse("MORSE-S1 start time could not be updated.", 503);
    await writeAudit(admin, guardian.id, "morse_signal_seeked", {
      startSeconds: body.startSeconds,
    });
    return NextResponse.json({ ok: true, startSeconds: body.startSeconds });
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

  if (body.action === "release_event") {
    if (!isEventCode(body.eventCode) || !validText(body.reason, 300)) {
      return errorResponse("Choose a canonical event and provide a release reason.");
    }
    const { data: releasedAt, error } = await admin.rpc("guardian_manual_release_event", {
      p_event_code: body.eventCode,
      p_guardian_id: guardian.id,
      p_reason: body.reason.trim(),
    });
    if (error) return errorResponse(error.message || "Event could not be released.", 409);
    return NextResponse.json({ ok: true, releasedAt });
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
      !validText(body.titleEn, 160) ||
      body.titleEn.trim() !== EVENT_TITLES_EN[eventCode] ||
      !validText(body.titleZh, 160) ||
      !validText(body.bodyEn, 5000) ||
      !validText(body.bodyZh, 5000) ||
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

    const scheduleOffset = (canonicalReleaseMinute ?? GAME_DURATION_SECONDS / 60 + 1) * 60_000;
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

  if (body.action === "set_clue_release") {
    if (
      typeof body.clueCode !== "string" ||
      !/^C(0[1-9]|[1-3][0-9]|4[0-7])$/.test(body.clueCode) ||
      body.clueCode === "C31" ||
      typeof body.released !== "boolean"
    ) {
      return errorResponse("Choose an eligible public clue ID.");
    }

    const query = body.released
      ? admin
          .from("released_public_clue_ids")
          .upsert(
            { clue_code: body.clueCode, released_by: guardian.id },
            { onConflict: "clue_code" },
          )
      : admin
          .from("released_public_clue_ids")
          .delete()
          .eq("clue_code", body.clueCode);
    const { error } = await query;
    if (error) return errorResponse("Released clue ID could not be updated.", 503);
    await writeAudit(admin, guardian.id, body.released ? "clue_id_released" : "clue_id_unreleased", {
      clueCode: body.clueCode,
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

  if (body.action === "set_final_code_enabled") {
    if (typeof body.enabled !== "boolean") {
      return errorResponse("Final Code enablement state is required.");
    }
    if (
      body.enabled &&
      (!board.game_started_at ||
        !["ACTIVE", "PAUSED", "COMPLETED"].includes(runtime.gameState) ||
        runtime.elapsedSeconds < FINAL_CODE_RELEASE_SECONDS)
    ) {
      return errorResponse("Final Code can only be enabled at or after T+57.", 409);
    }

    const { error } = await admin
      .from("guardian_controls")
      .update({
        final_code_override: body.enabled ? 1 : 0,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);
    if (error) return errorResponse("Final Code enablement could not be updated.", 503);
    await writeAudit(
      admin,
      guardian.id,
      body.enabled ? "final_code_enabled" : "final_code_disabled",
    );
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

  if (body.action === "record_outcome") {
    if (
      typeof body.preservationComplete !== "boolean" ||
      !validTally(body.roundOne) ||
      typeof body.runoffComplete !== "boolean" ||
      (body.runoffComplete && !validTally(body.roundTwo))
    ) {
      return errorResponse("Record 20 physical ballots for each completed voting round.");
    }

    const completedAt = body.preservationComplete
      ? body.preservationCompletedAtSeconds
      : null;
    if (
      body.preservationComplete &&
      (!isInteger(completedAt, 0, GAME_DURATION_SECONDS) || completedAt > runtime.elapsedSeconds)
    ) {
      return errorResponse("Enter a valid preservation completion time that has already occurred.");
    }

    const roundOne = body.roundOne as VoteTally;
    const roundTwo = body.runoffComplete ? (body.roundTwo as VoteTally) : null;
    const { error } = await admin
      .from("guardian_controls")
      .update({
        preservation_complete: body.preservationComplete,
        preservation_completed_at_seconds: completedAt,
        round_one_a: roundOne.A,
        round_one_b: roundOne.B,
        round_one_c: roundOne.C,
        runoff_complete: body.runoffComplete,
        round_two_a: roundTwo?.A ?? null,
        round_two_b: roundTwo?.B ?? null,
        round_two_c: roundTwo?.C ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);
    if (error) return errorResponse("Physical results could not be recorded.", 503);
    await writeAudit(admin, guardian.id, "physical_outcome_recorded", {
      preservationComplete: body.preservationComplete,
      preservationCompletedAtSeconds: completedAt,
      roundOne,
      runoffComplete: body.runoffComplete,
      roundTwo,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "publish_ending") {
    if (
      (body.ending !== "A" && body.ending !== "B" && body.ending !== "C") ||
      !validText(body.bodyEn, 2000) ||
      !validText(body.bodyZh, 2000) ||
      containsPrivateClueReference(body.bodyEn) ||
      containsPrivateClueReference(body.bodyZh)
    ) {
      return errorResponse("Select an ending and provide its announcement in both languages.");
    }

    const [{ data: controls, error: controlsError }, { data: attempts, error: attemptsError }] =
      await Promise.all([
        admin.from("guardian_controls").select("*").eq("id", true).single(),
        admin.from("final_code_attempts").select("succeeded, created_at"),
      ]);
    if (controlsError || attemptsError) return errorResponse("Ending rules could not be checked.", 503);

    const recommendation = recommendEnding({
      finalCodeSucceeded:
        board.game_started_at !== null &&
        attempts.some(
          (attempt) =>
            attempt.succeeded &&
            Date.parse(attempt.created_at) >= Date.parse(board.game_started_at),
        ),
      elapsedSeconds: runtime.elapsedSeconds,
      preservationComplete: controls.preservation_complete,
      preservationCompletedAtSeconds: controls.preservation_completed_at_seconds,
      roundOne: {
        A: controls.round_one_a,
        B: controls.round_one_b,
        C: controls.round_one_c,
      },
      runoffComplete: controls.runoff_complete,
      roundTwo: {
        A: controls.round_two_a,
        B: controls.round_two_b,
        C: controls.round_two_c,
      },
    });
    if (!recommendation) return errorResponse("Ending conditions are not complete yet.", 409);
    if (body.ending !== recommendation) {
      return errorResponse(`The approved rules recommend ending ${recommendation}.`, 409);
    }

    const endingLabels = {
      A: ["Public Accountability", "公共問責"],
      B: ["Independent Custody", "獨立保管"],
      C: ["HTW Retains Control", "HTW 保留控制權"],
    } as const;
    const [titleEn, titleZh] = endingLabels[recommendation];
    const { error } = await admin
      .from("game_board")
      .update({
        ending_title_en: titleEn,
        ending_title_zh: titleZh,
        ending_body_en: body.bodyEn.trim(),
        ending_body_zh: body.bodyZh.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);
    if (error) return errorResponse("Ending announcement could not be published.", 503);
    await writeAudit(admin, guardian.id, "ending_published", { ending: recommendation });
    return NextResponse.json({ ok: true, ending: recommendation });
  }

  return errorResponse("Unknown Guardian action.");
}
