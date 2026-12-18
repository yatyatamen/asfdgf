import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { code } from "@/utils/evergreen/code";
import { createAdminClient } from "@/utils/supabase/admin";

const COOKIE = "evergreen_staff_session";

function sign(value: string) {
  const secret = process.env.STAFF_SESSION_SECRET || code.staffPassword;
  if (!secret) throw new Error("Staff authentication is not configured.");
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

export function isStaff(request: NextRequest) {
  const cookie = request.cookies.get(COOKIE)?.value;
  if (!cookie) return false;
  const [payload, signature] = cookie.split(".");
  if (!payload || !signature) return false;
  const expected = Buffer.from(sign(payload));
  const supplied = Buffer.from(signature);
  return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}

export async function GET(request: NextRequest) {
  const credentialsConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  let databaseStatus: "ready" | "configuration_required" | "migration_required" | "unavailable" =
    "configuration_required";

  if (credentialsConfigured) {
    try {
      const admin = createAdminClient();
      const checks = await Promise.all([
        admin.from("evergreen_game_state").select("id").eq("id", true).maybeSingle(),
        admin.from("evergreen_locations").select("id").limit(1),
        admin.from("evergreen_announcements").select("id").limit(1),
      ]);
      databaseStatus = checks.some(({ error }) =>
        error?.code === "42P01" ||
        error?.code === "PGRST204" ||
        error?.code === "PGRST205"
      )
        ? "migration_required"
        : checks.some(({ error }) => error)
          ? "unavailable"
          : "ready";
    } catch {
      databaseStatus = "unavailable";
    }
  }

  let authenticated = false;
  try {
    authenticated = isStaff(request);
  } catch {
    authenticated = false;
  }

  return NextResponse.json({
    authenticated,
    staffConfigured: Boolean(code.staffPassword),
    databaseStatus,
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";
  const configured = code.staffPassword;
  if (!configured) {
    return NextResponse.json({
      error: "STAFF_PASSWORD is not configured in the server environment.",
    }, { status: 503 });
  }

  const expected = Buffer.from(configured);
  const supplied = Buffer.from(password);
  const valid = expected.length === supplied.length &&
    crypto.timingSafeEqual(expected, supplied);
  if (!valid) return NextResponse.json({ error: "INVALID STAFF PASSWORD." }, { status: 401 });

  const payload = crypto.randomBytes(24).toString("base64url");
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
