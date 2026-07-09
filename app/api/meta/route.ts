import { NextResponse } from "next/server";
import { loadNotes } from "@/lib/notes";

export async function GET() {
  const notes = await loadNotes();
  return NextResponse.json({ notes_count: notes.length });
}
