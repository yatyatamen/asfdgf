import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getGuardianUser } from "@/utils/supabase/guardian";
import { getPlayerAccount } from "@/utils/supabase/player";

export async function GET() {
  const player = await getPlayerAccount();
  const guardian = await getGuardianUser();
  const admin = createAdminClient();
  const { data: state } = await admin
    .from("v7_session_state")
    .select("password_accepted_at,star_shield_complete,x2_choice")
    .eq("id", true)
    .maybeSingle();

  if (!guardian && (!player || !state?.password_accepted_at)) {
    return NextResponse.json({ error: "Ivan Status is locked." }, { status: 403 });
  }

  return NextResponse.json({
    truth: [
      "Warning recorded on 5 December.",
      "Public summary published on 9 December.",
      "Ivan approved one more observation cycle.",
    ],
    ivanActions:
      "Ivan made a private export and deleted its transfer index. His motives were mixed, and he was not wholly innocent.",
    unresolved: {
      location: "UNKNOWN",
      lifeStatus: "UNCONFIRMED",
      offsiteCopy: "PREPARED / RECIPIENT UNKNOWN",
      latestPacket: "18 DEC",
      sourceNode: "UNREGISTERED",
      messageBody: "EMPTY",
      authentication: "UNVERIFIED",
    },
    finalMessage: "The copy you recovered is not the only record. The last receipt is still missing.",
    starShieldNote: state?.star_shield_complete ? "Ivan's Unsent Christmas Note" : null,
    x2: state?.x2_choice === "DISCLOSE"
      ? { type: "REDACTED_EXECUTIVE_CUSTODY_ORDER", text: "Redacted Executive Custody Order approved by G3." }
      : state?.x2_choice === "PROTECT"
        ? { type: "PRIVATE_ORDER_WITHHELD", text: "PRIVATE ORDER WITHHELD" }
        : null,
  }, { headers: { "Cache-Control": "no-store" } });
}
