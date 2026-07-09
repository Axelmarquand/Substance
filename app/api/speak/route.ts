import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const { text } = (await req.json()) as { text: string };
  const voiceId = process.env.ELEVENLABS_VOICE_ID;

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "",
      "content-type": "application/json",
    },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return NextResponse.json({ error: `Erreur ElevenLabs: ${res.status} ${errText.slice(0, 300)}` }, { status: 502 });
  }

  const audio = await res.arrayBuffer();
  return new NextResponse(audio, { headers: { "Content-Type": "audio/mpeg" } });
}
