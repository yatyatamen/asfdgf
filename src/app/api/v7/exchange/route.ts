import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPlayerAccount } from "@/utils/supabase/player";

export async function GET() {
  const player = await getPlayerAccount();
  if (!player) return NextResponse.json({ error: "Authenticated player access is required." }, { status: 401 });

  const admin = createAdminClient();
  const [{ data: items }, { data: state }] = await Promise.all([
    admin.from("v7_exchange_items").select("department,exchange_window,item_type,approved_text,source_ids,approved").eq("approved", true),
    admin.from("v7_session_state").select("first_briefing_enabled,final_exchange_enabled").eq("id", true).maybeSingle(),
  ]);
  return NextResponse.json({
    firstBriefingEnabled: state?.first_briefing_enabled ?? false,
    finalExchangeEnabled: state?.final_exchange_enabled ?? false,
    items: (items ?? []).map((item) => ({
      department: item.department,
      window: item.exchange_window,
      item_type: item.item_type,
      approved_text: item.approved_text,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}
