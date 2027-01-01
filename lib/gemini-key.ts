import { readFileSync } from "node:fs";
import { join } from "node:path";

// The Gemini key normally comes from the GEMINI_API_KEY environment variable.
// As a one-time bootstrap for hosts where the owner cannot edit environment
// variables directly, /api/setup-key can store it in the persistent data
// volume instead. The file is server-only and never served to browsers.
export function geminiKeyFile(): string {
  const dir = process.env.LAPORBERES_DATA_DIR || join(process.cwd(), ".data");
  return join(dir, "gemini-key.txt");
}

export function getGeminiKey(): string | undefined {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  try {
    const key = readFileSync(geminiKeyFile(), "utf8").trim();
    return key || undefined;
  } catch {
    return undefined;
  }
}
