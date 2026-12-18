import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { code } from "@/utils/evergreen/code";
import { createAdminClient } from "@/utils/supabase/admin";

const COOKIE = "evergreen_staff_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 12;
const MIN_SESSION_SECRET_BYTES = 32;

function sessionSecret() {
  const secret = process.env.STAFF_SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret) < MIN_SESSION_SECRET_BYTES) {
    throw new Error("STAFF_SESSION_SECRET must contain at least 32 bytes.");
  }
  return secret;
}

function sign(value: string) {
  return crypto.createHmac("sha256", sessionSecret()).update(value).digest("base64url");
}

export function isStaff(request: NextRequest) {
  try {
    const cookie = request.cookies.get(COOKIE)?.value;
    if (!cookie) return false;
    const [payload, signature, extra] = cookie.split(".");
    if (!payload || !signature || extra) return false;
    const expected = Buffer.from(sign(payload));
    const supplied = Buffer.from(signature);
    if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) return false;

    const claims: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof claims !== "object" || claims === null || !("expiresAt" in claims)) return false;
    const expiresAt = claims.expiresAt;
    const now = Math.floor(Date.now() / 1000);
    return typeof expiresAt === "number" &&
      Number.isSafeInteger(expiresAt) &&
      expiresAt > now &&
      expiresAt <= now + SESSION_DURATION_SECONDS;
  } catch {
    return false;
  }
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
    staffConfigured: Boolean(
      code.staffPassword &&
      process.env.STAFF_SESSION_SECRET &&
      Buffer.byteLength(process.env.STAFF_SESSION_SECRET) >= MIN_SESSION_SECRET_BYTES,
    ),
    databaseStatus,
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";
  const configured = code.staffPassword;
  let secretIsConfigured = true;
  try {
    sessionSecret();
  } catch {
    secretIsConfigured = false;
  }
  if (!configured || !secretIsConfigured) {
    return NextResponse.json({
      error: "STAFF_PASSWORD and a random 32-byte STAFF_SESSION_SECRET must be configured on the server.",
    }, { status: 503 });
  }

  const expected = Buffer.from(configured);
  const supplied = Buffer.from(password);
  const valid = expected.length === supplied.length &&
    crypto.timingSafeEqual(expected, supplied);
  if (!valid) return NextResponse.json({ error: "INVALID STAFF PASSWORD." }, { status: 401 });

  const payload = Buffer.from(JSON.stringify({
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
    nonce: crypto.randomBytes(24).toString("base64url"),
  })).toString("base64url");
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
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
