import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ error: "Retired X1/X2 event controls." }, { status: 410 });
}

export async function POST() {
  return NextResponse.json({ error: "Retired X1/X2 event controls." }, { status: 410 });
}
