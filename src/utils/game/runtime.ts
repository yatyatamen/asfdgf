import "server-only";

import { createAdminClient } from "@/utils/supabase/admin";
import {
  GAME_DURATION_SECONDS,
  type GameState,
} from "@/utils/game/constants";

export {
  C24_DISPLAY_SECONDS,
  C31_INSTRUCTIONS_SECONDS,
  C31_VERIFICATION_DEADLINE_SECONDS,
  C32_RELEASE_SECONDS,
  FINAL_VOTE_START_SECONDS,
  FINAL_CODE_RELEASE_SECONDS,
  GAME_DURATION_SECONDS,
  MORSE_SIGNAL_RELEASE_SECONDS,
  MORSE_TEXT_FALLBACK_SECONDS,
  MORSE_WARNING_SECONDS,
  PRESERVATION_DEADLINE_SECONDS,
  type GameState,
} from "@/utils/game/constants";

export async function getGameRuntime() {
  const admin = createAdminClient();
  const [{ data: initialBoard, error }, { data: elapsed, error: elapsedError }] =
    await Promise.all([
      admin.from("game_board").select("*").eq("id", true).single(),
      admin.rpc("current_game_elapsed_seconds"),
    ]);

  if (error || elapsedError) throw new Error("Game state could not be loaded.");

  let elapsedSeconds = Math.min(GAME_DURATION_SECONDS, Number(elapsed));

  if (initialBoard.game_state === "ACTIVE" && elapsedSeconds >= GAME_DURATION_SECONDS) {
    const { error: completionError } = await admin.rpc("complete_game_if_elapsed");
    if (completionError) throw new Error("Game completion could not be recorded.");
  }

  if (initialBoard.game_state === "ACTIVE" && elapsedSeconds < GAME_DURATION_SECONDS) {
    const { error: releaseError } = await admin.rpc("release_due_game_events");
    if (releaseError) {
      throw new Error("Scheduled game events could not be released.");
    }
    const { error: statusScheduleError } = await admin.rpc("apply_due_status_changes");
    if (statusScheduleError) {
      throw new Error("Scheduled game actions could not be processed.");
    }
    const { error: choiceDeadlineError } = await admin.rpc("process_x2_choice_deadline_v2");
    if (choiceDeadlineError) {
      throw new Error("The V2 X2 choice deadline could not be processed.");
    }
  }

  const [{ data: board, error: boardError }, { data: currentElapsed, error: currentElapsedError }] =
    await Promise.all([
      admin.from("game_board").select("*").eq("id", true).single(),
      admin.rpc("current_game_elapsed_seconds"),
    ]);
  if (boardError || currentElapsedError) {
    throw new Error("Game state could not be refreshed.");
  }
  elapsedSeconds = Math.min(GAME_DURATION_SECONDS, Number(currentElapsed));
  const gameState = board.game_state as GameState;

  return {
    admin,
    board,
    gameState,
    elapsedSeconds,
    remainingSeconds: Math.max(0, GAME_DURATION_SECONDS - elapsedSeconds),
    running: gameState === "ACTIVE" && elapsedSeconds < GAME_DURATION_SECONDS,
  };
}
