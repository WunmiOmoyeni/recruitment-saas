// Server-side text extraction from uploaded CVs (PDF and DOCX).
//
// Extraction must NEVER block an application: if anything goes wrong we log it
// and return "" so the applicant is still saved (just without CV text).

import mammoth from "mammoth";
import { extractText } from "unpdf";
import type { CvExt } from "@/lib/cv";
import { readCv } from "@/lib/storage";

const MAX_CHARS = 20_000; // matches the limit in lib/validation/applicant.ts

function clean(text: string): string {
  return text
    .split("\u0000")
    .join("") // Postgres TEXT columns cannot store NUL characters
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_CHARS);
}

export async function extractCvTextFromBytes(bytes: Uint8Array, ext: CvExt): Promise<string> {
  try {
    if (ext === "pdf") {
      const { text } = await extractText(bytes, { mergePages: true });
      return clean(text);
    }
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return clean(value);
  } catch (error) {
    console.error("Could not extract CV text", error);
    return "";
  }
}

/** For a CV that was just uploaded (the file is validated before this is called). */
export async function extractCvText(file: File, ext: CvExt): Promise<string> {
  return extractCvTextFromBytes(new Uint8Array(await file.arrayBuffer()), ext);
}

/** For a CV that is already in storage (e.g. applicants saved before text extraction existed). */
export async function extractStoredCvText(pathname: string): Promise<string> {
  const ext = pathname.toLowerCase().split(".").pop();
  if (ext !== "pdf" && ext !== "docx") return "";
  try {
    const body = await readCv(pathname);
    if (!body) return "";
    const bytes = new Uint8Array(await new Response(body).arrayBuffer());
    return extractCvTextFromBytes(bytes, ext);
  } catch (error) {
    console.error("Could not read stored CV", error);
    return "";
  }
}
