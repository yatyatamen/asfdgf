import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({ error: "Retired P12/X12 terminal." }, { status: 410 });
}
