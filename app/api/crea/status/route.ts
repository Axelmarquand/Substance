import { NextRequest, NextResponse } from "next/server";

const HIGGSFIELD_BASE_URL = "https://platform.higgsfield.ai";
const DONE_STATUSES = new Set(["completed", "failed", "nsfw", "canceled"]);

export async function GET(req: NextRequest) {
  const requestId = req.nextUrl.searchParams.get("id");
  if (!requestId) {
    return NextResponse.json({ status: "error", message: "Paramètre id manquant." }, { status: 400 });
  }

  const apiKey = process.env.HIGGSFIELD_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ status: "error", message: "HIGGSFIELD_API_KEY absent des variables d'environnement." }, { status: 400 });
  }

  const res = await fetch(`${HIGGSFIELD_BASE_URL}/requests/${requestId}/status`, {
    headers: { Authorization: `Key ${apiKey}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    return NextResponse.json({ status: "error", message: `Erreur Higgsfield: ${res.status} ${errText.slice(0, 300)}` }, { status: 502 });
  }

  const data = await res.json();
  const done = DONE_STATUSES.has(data.status);
  let mediaUrl: string | null = null;
  if (data.status === "completed") {
    mediaUrl = data.images?.[0]?.url ?? data.videos?.[0]?.url ?? null;
  }

  return NextResponse.json({ status: data.status, done, media_url: mediaUrl });
}
