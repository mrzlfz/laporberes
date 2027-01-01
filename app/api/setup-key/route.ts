import { timingSafeEqual } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { NextResponse } from "next/server";
import { geminiKeyFile, getGeminiKey } from "@/lib/gemini-key";

// One-time owner bootstrap: enabled only while SETUP_TOKEN is set in the
// environment, and only until a key exists. The operator removes SETUP_TOKEN
// and redeploys right after setup, which closes this endpoint completely.
export async function POST(request: Request) {
  const expected = process.env.SETUP_TOKEN;
  if (!expected) {
    return NextResponse.json({ error: "Setup is closed." }, { status: 404 });
  }
  if (getGeminiKey()) {
    return NextResponse.json(
      { error: "A Gemini key is already configured." },
      { status: 409 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    token?: string;
    key?: string;
  } | null;
  const token = body?.token ?? "";
  const key = (body?.key ?? "").trim();
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Invalid setup token." }, { status: 403 });
  }
  if (key.length < 20 || key.length > 200 || /\s/.test(key)) {
    return NextResponse.json(
      { error: "That does not look like an API key." },
      { status: 400 },
    );
  }
  const file = geminiKeyFile();
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, key, { mode: 0o600 });
  return NextResponse.json({ ok: true, geminiConfigured: true });
}
