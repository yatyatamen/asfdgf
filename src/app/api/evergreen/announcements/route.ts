import { connection, NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { isStaff } from "../auth/route";

export async function POST(request: NextRequest) {
  await connection();
  if (!isStaff(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
  if (!title || !message) return NextResponse.json({ error: "TITLE AND MESSAGE REQUIRED." }, { status: 400 });

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("evergreen_announcements")
      .insert({ title, message })
      .select()
      .single();
    if (error) return NextResponse.json({ error: "Unable to publish announcement." }, { status: 500 });
    return NextResponse.json({ announcement: data });
  } catch {
    return NextResponse.json({ error: "SUPABASE_NOT_CONFIGURED." }, { status: 503 });
  }
}
