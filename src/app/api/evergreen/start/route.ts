import { connection, NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { isStaff } from "../auth/route";

export async function POST(request: NextRequest) {
  await connection();
  if (!isStaff(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("evergreen_start_game");
    if (error) {
      console.error("Evergreen game start RPC failed", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      if (error.code === "42883" || error.code === "PGRST202") {
        return NextResponse.json({ error: "GAME_START_FUNCTION_MISSING: apply the Evergreen Supabase migration." }, { status: 503 });
      }
      if (error.code === "42501") {
        return NextResponse.json({ error: "DATABASE_PERMISSION_MISSING: rerun the updated Evergreen migration." }, { status: 503 });
      }
      const diagnostic = error.message?.slice(0, 300);
      return NextResponse.json({
        error: `DATABASE_ERROR (${error.code ?? "unknown"}): game did not start${diagnostic ? `: ${diagnostic}` : "."}`,
      }, { status: 503 });
    }
    if (!data?.ok) return NextResponse.json({ error: "GAME HAS ALREADY STARTED." }, { status: 409 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "SUPABASE_NOT_CONFIGURED: add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to the server environment." }, { status: 503 });
  }
}
