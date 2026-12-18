import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ error: "Timed public state retired." }, { status: 410 });
}
