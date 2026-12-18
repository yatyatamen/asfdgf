import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ error: "Timed event feed retired." }, { status: 410 });
}
