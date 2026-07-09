import { NextResponse } from "next/server";

// Route de diagnostic temporaire — liste les voix premade (gratuites) du compte ElevenLabs configuré.
export async function GET() {
  const res = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "" },
  });
  if (!res.ok) {
    return NextResponse.json({ error: await res.text() }, { status: 502 });
  }
  const data = await res.json();
  const premade = (data.voices ?? [])
    .filter((v: { category: string }) => v.category === "premade")
    .map((v: { voice_id: string; name: string; labels: Record<string, string> }) => ({
      voice_id: v.voice_id,
      name: v.name,
      labels: v.labels,
    }));
  return NextResponse.json({ premade });
}
