import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ error: "Retired private X portal." }, { status: 410 });
}
