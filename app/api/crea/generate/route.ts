import { NextRequest, NextResponse } from "next/server";

const HIGGSFIELD_BASE_URL = "https://platform.higgsfield.ai";

export async function POST(req: NextRequest) {
  const { mode, prompt } = (await req.json()) as { mode: "image" | "video"; prompt: string };

  const apiKey = process.env.HIGGSFIELD_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ status: "error", message: "HIGGSFIELD_API_KEY absent des variables d'environnement." }, { status: 400 });
  }

  const application = mode === "video" ? process.env.HIGGSFIELD_VIDEO_APP : process.env.HIGGSFIELD_IMAGE_APP;
  if (!application) {
    return NextResponse.json({
      status: "error",
      message: "Renseigne HIGGSFIELD_IMAGE_APP / HIGGSFIELD_VIDEO_APP dans les variables Vercel avec le slug exact depuis cloud.higgsfield.ai.",
    }, { status: 400 });
  }

  const res = await fetch(`${HIGGSFIELD_BASE_URL}/${application}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prompt }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return NextResponse.json({ status: "error", message: `Erreur Higgsfield: ${res.status} ${errText.slice(0, 300)}` }, { status: 502 });
  }

  const data = await res.json();
  return NextResponse.json({ status: "submitted", request_id: data.request_id, mode });
}
