import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ error: "Retired V6 API." }, { status: 410 });
}

export async function POST() {
  return NextResponse.json({ error: "Retired V6 API." }, { status: 410 });
}
