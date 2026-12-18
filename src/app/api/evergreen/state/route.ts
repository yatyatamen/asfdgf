import { connection, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

export async function GET() {
  await connection();
  const admin = createAdminClient();
  await admin.rpc("evergreen_expire_game");
  const [{ data: state }, { data: announcements }, { data: locations }] =
    await Promise.all([
      admin.from("evergreen_game_state").select("*").eq("id", true).single(),
      admin
        .from("evergreen_announcements")
        .select("*")
        .order("posted_at", { ascending: false })
        .limit(50),
      admin.from("evergreen_locations").select("*").order("id"),
    ]);

  return NextResponse.json({
    state,
    announcements: announcements ?? [],
    locations: locations ?? [],
    serverTime: new Date().toISOString(),
  });
}
