import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ error: "Use department-scoped V7 APIs." }, { status: 410 });
}

export async function POST() {
  return NextResponse.json({ error: "Use department-scoped V7 APIs." }, { status: 410 });
}
