import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { code } from "@/utils/evergreen/code";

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
  return NextResponse.json({ authenticated: isStaff(request) });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";
  const configured = code.staffPassword;
  if (!configured) return NextResponse.json({ error: "Staff authentication is not configured." }, { status: 503 });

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
