import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { containsPrivateClueReference } from "@/utils/game/announcement";
import { PUBLIC_EVENT_CONFIG } from "@/utils/game/public-event-config";
import { getGameRuntime } from "@/utils/game/runtime";
import { getPlayerAccount } from "@/utils/supabase/player";

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET() {
  if (!(await getPlayerAccount())) {
    return errorResponse("Authenticated player access is required.", 401);
  }

  let runtime: Awaited<ReturnType<typeof getGameRuntime>>;
  try {
    runtime = await getGameRuntime();
  } catch {
    return errorResponse("Shared Clues are temporarily unavailable.", 503);
  }

  const admin = createAdminClient();
  const [{ data: controls, error: controlsError }, { data: clues, error: cluesError }] =
    await Promise.all([
      admin
        .from("guardian_controls")
        .select("shared_clues_enabled")
        .eq("id", true)
        .single(),
      admin
        .from("shared_clue_submissions")
        .select("id, clue_code, note, created_at")
        .eq("status", "APPROVED")
        .order("created_at", { ascending: false }),
    ]);

  if (controlsError || cluesError) {
    return errorResponse("Shared Clues are temporarily unavailable.", 503);
  }

  let c52Released = false;
  if (runtime.elapsedSeconds >= 63 * 60 && runtime.board.game_started_at) {
    const { data: disclosure } = await admin
      .from("c31_release_status")
      .select("status")
      .eq("id", true)
      .eq("game_started_at", runtime.board.game_started_at)
      .maybeSingle();
    c52Released = disclosure?.status === "PUBLICLY RELEASED";
  }

  return NextResponse.json(
    {
      enabled: controls.shared_clues_enabled,
      clues: controls.shared_clues_enabled
        ? clues.filter(
            (clue) =>
              !containsPrivateClueReference(clue.note) &&
              (clue.clue_code === "C52"
                ? c52Released
                : PUBLIC_EVENT_CONFIG.some(
                    (event) =>
                      event.visibility === "PUBLIC" &&
                      Boolean(runtime.board.game_started_at) &&
                      event.time * 60 <= runtime.elapsedSeconds &&
                      event.publicClueIds.includes(clue.clue_code),
                  )),
          )
        : [],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!(await getPlayerAccount())) {
    return errorResponse("Authenticated player access is required.", 401);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return errorResponse("Invalid clue note. / 分享記錄無效。");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return errorResponse("Invalid clue note. / 分享記錄無效。");
  }

  const clueCode = typeof body.clueCode === "string" ? body.clueCode : null;
  let runtime: Awaited<ReturnType<typeof getGameRuntime>>;
  try {
    runtime = await getGameRuntime();
  } catch {
    return errorResponse("Clue note could not be verified. / 未能核實分享記錄。", 503);
  }
  let c52Released = false;
  if (clueCode === "C52" && runtime.elapsedSeconds >= 63 * 60 && runtime.board.game_started_at) {
    const admin = createAdminClient();
    const { data: disclosure } = await admin
      .from("c31_release_status")
      .select("status")
      .eq("id", true)
      .eq("game_started_at", runtime.board.game_started_at)
      .maybeSingle();
    c52Released = disclosure?.status === "PUBLICLY RELEASED";
  }
  const releasedPublicClue = clueCode !== null && PUBLIC_EVENT_CONFIG.some(
      (event) =>
        event.visibility === "PUBLIC" &&
        Boolean(runtime.board.game_started_at) &&
        event.time * 60 <= runtime.elapsedSeconds &&
        event.publicClueIds.includes(clueCode),
    ) || c52Released;
  if (
    clueCode === null ||
    !releasedPublicClue ||
    typeof body.note !== "string" ||
    body.note.trim().length < 1 ||
    body.note.length > 250 ||
    containsPrivateClueReference(body.note)
  ) {
    return errorResponse(
      "Enter an eligible released public clue ID and a note of 250 characters or fewer. / 請輸入符合資格的已公開證物編號及不多於 250 字元的記錄。",
    );
  }

  const admin = createAdminClient();
  const { data: controls, error: controlsError } = await admin
    .from("guardian_controls")
    .select("shared_clues_enabled")
    .eq("id", true)
    .single();

  if (controlsError) {
    return errorResponse("Clue note could not be verified. / 未能核實分享記錄。", 503);
  }
  if (!controls.shared_clues_enabled) {
    return errorResponse("Shared Clues are not available yet. / 分享線索暫未開放。", 403);
  }
  const { error } = await admin.from("shared_clue_submissions").insert({
    clue_code: clueCode,
    note: body.note.trim(),
  });
  if (error) return errorResponse("Clue note could not be submitted. / 分享記錄未能提交。", 503);

  return NextResponse.json(
    {
      submitted: true,
      message:
        "Your note has been sent for Guardian review. It will appear only if approved. / 你的記錄已交由 Guardian 審核；只有批准後才會公開顯示。",
    },
    { status: 201 },
  );
}
