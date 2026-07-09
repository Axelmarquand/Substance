import { get } from "@vercel/blob";

export interface Note {
  title: string;
  group: string;
  text: string;
}

const STOPWORDS = new Set([
  "le", "la", "les", "de", "des", "du", "un", "une", "et", "en", "à", "a",
  "pour", "sur", "dans", "avec", "que", "qui", "est", "ce", "ces", "au",
  "aux", "se", "son", "sa", "ses", "je", "tu", "il", "elle", "nous", "vous",
  "the", "of", "to", "for", "and", "is", "on", "in", "with",
]);

function tokenize(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-zàâçéèêëîïôûùüÿñæœ0-9]+/g) ?? [];
  return matches.filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

let cachedNotes: Note[] | null = null;

export async function loadNotes(): Promise<Note[]> {
  if (cachedNotes) return cachedNotes;

  const result = await get("notes.json", {
    access: "private",
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });

  if (!result) {
    console.error("notes.json introuvable dans le store Blob — lance scripts/sync-notes-to-blob.mjs");
    cachedNotes = [];
    return cachedNotes;
  }

  const text = await new Response(result.stream).text();
  cachedNotes = JSON.parse(text) as Note[];
  return cachedNotes;
}

export function topNotes(query: string, notes: Note[], k = 6): Note[] {
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0) return [];

  const scored = notes
    .map((note) => {
      const titleTokens = new Set(tokenize(note.title));
      const bodyTokens = tokenize(note.text);
      let score = 0;
      for (const t of queryTokens) if (titleTokens.has(t)) score += 3;
      for (const t of bodyTokens) if (queryTokens.has(t)) score += 1;
      return { score, note };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, k).map((s) => s.note);
}

export function notesContextBlock(notes: Note[]): string {
  if (notes.length === 0) return "(aucune note pertinente trouvée pour cette question)";
  return notes
    .map((n) => `### ${n.title}\n${n.text.slice(0, 700).trim()}`)
    .join("\n\n");
}
