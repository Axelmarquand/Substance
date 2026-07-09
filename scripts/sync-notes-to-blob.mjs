// Port de jarvis/notes_sync.py : construit le corpus de notes Substance Running et
// l'upload vers un store Vercel Blob PRIVÉ (auth requise pour lire), plutôt que de
// l'écrire dans le repo (le repo GitHub est public — ce corpus contient
// stratégie/pricing/brand book et ne doit jamais y être committé).
//
// Usage : cd substance-app && node scripts/sync-notes-to-blob.mjs
// (BLOB_READ_WRITE_TOKEN est déjà dans .env.local après `vercel link` + `vercel blob create-store`)

import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import mammoth from "mammoth";
import xlsx from "xlsx";
import { put } from "@vercel/blob";

try {
  process.loadEnvFile(path.join(import.meta.dirname, "..", ".env.local"));
} catch {
  // .env.local absent : les variables doivent déjà être dans l'environnement
}

const SUBSTANCE_DIR = path.join(process.env.HOME, "Documents/Claude/Projects/SUBSTANCE");
const SKILLS_DIR = path.join(SUBSTANCE_DIR, "skills");

const DOCX_SOURCES = [path.join(SUBSTANCE_DIR, "substance_brand_book.docx")];
const XLSX_SOURCES = [
  path.join(SUBSTANCE_DIR, "50_themes_substance.xlsx"),
  path.join(SUBSTANCE_DIR, "20_slides_DA.xlsx"),
];

function exists(p) {
  try { statSync(p); return true; } catch { return false; }
}

function readMarkdownDir(dir, group) {
  if (!exists(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => ({
      title: path.basename(f, ".md"),
      group,
      text: readFileSync(path.join(dir, f), "utf-8"),
    }));
}

function readSkillPrompts() {
  if (!exists(SKILLS_DIR)) return [];
  return readdirSync(SKILLS_DIR)
    .map((skillDir) => path.join(SKILLS_DIR, skillDir, "SKILL.md"))
    .filter(exists)
    .map((p) => ({
      title: `skill-${path.basename(path.dirname(p))}`,
      group: "skill",
      text: readFileSync(p, "utf-8"),
    }));
}

async function readDocx() {
  const notes = [];
  for (const docxPath of DOCX_SOURCES) {
    if (!exists(docxPath)) continue;
    const { value: text } = await mammoth.extractRawText({ path: docxPath });
    notes.push({ title: path.basename(docxPath, ".docx"), group: "brand", text });
  }
  return notes;
}

function readXlsx() {
  const notes = [];
  for (const xlsxPath of XLSX_SOURCES) {
    if (!exists(xlsxPath)) continue;
    const workbook = xlsx.readFile(xlsxPath);
    for (const sheetName of workbook.SheetNames) {
      const rows = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });
      if (rows.length === 0) continue;
      const [header, ...dataRows] = rows;
      const lines = dataRows
        .filter((row) => row.some((v) => v !== undefined && v !== ""))
        .map((row) =>
          header
            .map((h, i) => (row[i] !== undefined && row[i] !== "" ? `${h}: ${row[i]}` : null))
            .filter(Boolean)
            .join(" · "),
        )
        .filter(Boolean);
      if (lines.length > 0) {
        notes.push({
          title: `${path.basename(xlsxPath, ".xlsx")}-${sheetName}`,
          group: "brand",
          text: lines.map((l) => `- ${l}`).join("\n"),
        });
      }
    }
  }
  return notes;
}

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error("BLOB_READ_WRITE_TOKEN manquant — lance `vercel link` puis `vercel blob create-store` d'abord.");
    process.exit(1);
  }

  const notes = [
    ...readMarkdownDir(SUBSTANCE_DIR, "brand"),
    ...readMarkdownDir(path.join(SUBSTANCE_DIR, "seo"), "seo"),
    ...readSkillPrompts(),
    ...(await readDocx()),
    ...readXlsx(),
  ];

  console.log(`${notes.length} notes rassemblées, upload vers le store Blob privé…`);

  await put("notes.json", JSON.stringify(notes), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });

  console.log(`OK — notes.json uploadé (${notes.length} notes) dans le store privé.`);
}

main().catch((e) => {
  console.error("Échec du sync notes -> Blob:", e);
  process.exit(1);
});
