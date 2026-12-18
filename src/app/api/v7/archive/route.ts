import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPlayerAccount } from "@/utils/supabase/player";

export async function GET() {
  const player = await getPlayerAccount();
  if (!player) return NextResponse.json({ error: "Authenticated player access is required." }, { status: 401 });
  const department = player.profile.department;
  if (!department) return NextResponse.json({ clues: [] });

  const admin = createAdminClient();
  const { data: clues } = await admin
    .from("v7_clues")
    .select("id,title_en,title_zh,body_en,body_zh,department,released,shared,public_archive,related_clue_ids,released_at")
    .eq("department", department)
    .eq("released", true);

  return NextResponse.json({
    clues: (clues ?? []).map((clue) => ({
      id: clue.id,
      titleEn: clue.title_en,
      titleZh: clue.title_zh,
      bodyEn: clue.shared && clue.public_archive ? clue.body_en : null,
      bodyZh: clue.shared && clue.public_archive ? clue.body_zh : null,
      department: clue.department,
      releasedAt: clue.released_at,
      relatedClueIds: clue.related_clue_ids,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}
