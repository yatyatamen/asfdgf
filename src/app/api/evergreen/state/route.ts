import { connection, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

export async function GET() {
  await connection();
  try {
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
  } catch {
    return NextResponse.json({
      state: {
        status: "NOT STARTED",
        started_at: null,
        ended_at: null,
        winner: null,
        star_shield_active: false,
      },
      announcements: [],
      locations: [
        { id: "RD", department_name: "R&D BASE", identification: "R&D", physical_location: "LOCATION TO BE CONFIRMED" },
        { id: "CYBER", department_name: "CYBER BASE", identification: "CYBER", physical_location: "LOCATION TO BE CONFIRMED" },
        { id: "SECURITY", department_name: "SECURITY BASE", identification: "SECURITY", physical_location: "LOCATION TO BE CONFIRMED" },
        { id: "INFRASTRUCTURE", department_name: "INFRASTRUCTURE BASE", identification: "INFRASTRUCTURE", physical_location: "LOCATION TO BE CONFIRMED" },
      ],
      serverTime: new Date().toISOString(),
      configurationError: "SUPABASE_NOT_CONFIGURED",
    }, { status: 503 });
  }
}
