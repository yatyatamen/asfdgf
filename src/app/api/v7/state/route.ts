import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPlayerAccount } from "@/utils/supabase/player";

export async function GET() {
  const player = await getPlayerAccount();
  if (!player) {
    return NextResponse.json({ error: "Authenticated player access is required." }, { status: 401 });
  }

  const admin = createAdminClient();
  const [{ data: departments }, { data: state }] = await Promise.all([
    admin.from("v7_departments").select("id,name_en,name_zh,route_state").order("id"),
    admin.from("v7_session_state").select("first_briefing_enabled,final_exchange_enabled,recovery_enabled,password_accepted_at,star_shield_complete,x2_choice").eq("id", true).maybeSingle(),
  ]);

  return NextResponse.json({
    departments: departments ?? [],
    ownDepartment: player.profile.department,
    briefingEnabled: state?.first_briefing_enabled ?? false,
    finalExchangeEnabled: state?.final_exchange_enabled ?? false,
    recoveryEnabled: state?.recovery_enabled ?? false,
    passwordAccepted: Boolean(state?.password_accepted_at),
  }, { headers: { "Cache-Control": "no-store" } });
}
