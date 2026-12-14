import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { containsPrivateClueReference } from "@/utils/game/announcement";

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET() {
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

  return NextResponse.json(
    {
      enabled: controls.shared_clues_enabled,
      clues: controls.shared_clues_enabled
        ? clues.filter((clue) => !containsPrivateClueReference(clue.note))
        : [],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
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

  if (
    typeof body.clueCode !== "string" ||
    !/^C(0[1-9]|[1-3][0-9]|4[0-9]|5[0-2])$/.test(body.clueCode) ||
    body.clueCode === "C31" ||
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
  const [{ data: controls, error: controlsError }, { data: releasedClue, error: clueError }] =
    await Promise.all([
      admin
        .from("guardian_controls")
        .select("shared_clues_enabled")
        .eq("id", true)
        .single(),
      admin
        .from("released_public_clue_ids")
        .select("clue_code")
        .eq("clue_code", body.clueCode)
        .maybeSingle(),
    ]);

  if (controlsError || clueError) {
    return errorResponse("Clue note could not be verified. / 未能核實分享記錄。", 503);
  }
  if (!controls.shared_clues_enabled) {
    return errorResponse("Shared Clues are not available yet. / 分享線索暫未開放。", 403);
  }
  if (!releasedClue) {
    return errorResponse("That clue is not available for sharing. / 此證物未開放分享。", 400);
  }

  const { error } = await admin.from("shared_clue_submissions").insert({
    clue_code: body.clueCode,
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
