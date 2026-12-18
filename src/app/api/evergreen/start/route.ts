import { connection, NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { isStaff } from "../auth/route";

export async function POST(request: NextRequest) {
  await connection();
  if (!isStaff(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("evergreen_start_game");
    if (error) return NextResponse.json({ error: "Unable to start game." }, { status: 500 });
    if (!data?.ok) return NextResponse.json({ error: "GAME HAS ALREADY STARTED." }, { status: 409 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "SUPABASE_NOT_CONFIGURED." }, { status: 503 });
  }
}
