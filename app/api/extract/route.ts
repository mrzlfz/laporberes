import { NextResponse } from "next/server";
import { getGeminiKey } from "@/lib/gemini-key";
import type { ExtractedCase } from "@/lib/cases";

// Gemini is called here, server-side only. The API key never reaches the
// browser or the public repo. See README "Where Gemini is called".

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const CATEGORIES = [
  "flooding",
  "road_damage",
  "waste",
  "street_lighting",
  "water_supply",
  "public_safety",
  "other",
];

const PROMPT = `You are the intake engine for LaporBeres, a public-service case system for an Indonesian local government.
Read the citizen's photo, voice note, text, and location together. The citizen may write or speak Indonesian.
Return ONLY a JSON object with exactly these fields:
{
  "title": "short English title, max 8 words",
  "category": one of ${JSON.stringify(CATEGORIES)},
  "urgency": "low" | "medium" | "high" | "critical",
  "summary": "2-3 sentence English summary of the problem and its effect",
  "affectedPeople": "who is affected, in English",
  "locationClues": "landmarks or clues that help an officer find the spot",
  "evidenceQuality": "weak" | "moderate" | "strong",
  "missingInfo": ["short questions for anything important that is missing"],
  "confidence": number between 0 and 1,
  "citizenReply": "warm plain-language reply in Indonesian telling the citizen their report was received and what happens next",
  "officerNote": "one practical next step for the officer, in English"
}
Judge urgency by danger and disruption, not by how loudly the citizen complains.
Urgency rubric:
- "critical": immediate danger to life or homes, such as a breached embankment flooding homes, a gas leak, or people evacuating.
- "high": an essential service has stopped for a neighbourhood (for example no clean water for a day or more), flooding blocks a road or market so people cannot pass or trade, or a hazard is likely to cause an accident soon (hanging cable within reach, cracked bridge still in use, toxic waste in a drain, a tree leaning over power lines, a near-miss already reported).
- "medium": real disruption but people can still pass or cope, such as a pothole on a school route, an uncollected waste pile, street lights out, a leaking pipe, or a blocked drain flooding a yard.
- "low": inconvenience or cosmetic damage, such as faded road markings, one flickering park lamp, a full park bin, cloudy tap water, or a broken notice board.
Category guidance: "road_damage" is physical damage to a road or bridge surface or structure. "public_safety" is a hazard or obstruction caused by behaviour or objects, such as sidewalk parking forcing pedestrians onto the road, a leaning tree, or a gas smell, even when a road is involved.
If the evidence does not show a public-service problem, use category "other", urgency "low", evidenceQuality "weak", and say so in the summary.`;

function demoExtraction(text: string): ExtractedCase {
  const lower = text.toLowerCase();
  const category = /banjir|flood|air naik/.test(lower)
    ? "flooding"
    : /lubang|jalan rusak|pothole|road/.test(lower)
      ? "road_damage"
      : /sampah|waste|trash/.test(lower)
        ? "waste"
        : /lampu|gelap|light/.test(lower)
          ? "street_lighting"
          : "other";
  return {
    title: "Citizen report awaiting AI extraction",
    category,
    urgency: category === "flooding" ? "high" : "medium",
    summary:
      text.trim() ||
      "Demo mode: connect a Gemini API key to extract this report automatically.",
    affectedPeople: "Nearby residents",
    locationClues: "From the map pin provided by the citizen",
    evidenceQuality: "moderate",
    missingInfo: [],
    confidence: 0.5,
    citizenReply:
      "Terima kasih, laporan Anda sudah kami terima dan akan diverifikasi petugas. Anda dapat memantau progresnya di halaman ini.",
    officerNote: "Demo mode draft. Verify the evidence before assigning.",
  };
}

function coerce(raw: unknown, fallbackText: string): ExtractedCase {
  const base = demoExtraction(fallbackText);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, d: string) =>
    typeof v === "string" && v.trim() ? v.trim() : d;
  const category = CATEGORIES.includes(r.category as string)
    ? (r.category as string)
    : base.category;
  const urgency = ["low", "medium", "high", "critical"].includes(
    r.urgency as string,
  )
    ? (r.urgency as ExtractedCase["urgency"])
    : base.urgency;
  const evidenceQuality = ["weak", "moderate", "strong"].includes(
    r.evidenceQuality as string,
  )
    ? (r.evidenceQuality as ExtractedCase["evidenceQuality"])
    : base.evidenceQuality;
  const confidence =
    typeof r.confidence === "number"
      ? Math.min(1, Math.max(0, r.confidence))
      : base.confidence;
  return {
    title: str(r.title, base.title),
    category,
    urgency,
    summary: str(r.summary, base.summary),
    affectedPeople: str(r.affectedPeople, base.affectedPeople),
    locationClues: str(r.locationClues, base.locationClues),
    evidenceQuality,
    missingInfo: Array.isArray(r.missingInfo)
      ? r.missingInfo.filter((x): x is string => typeof x === "string").slice(0, 4)
      : [],
    confidence,
    citizenReply: str(r.citizenReply, base.citizenReply),
    officerNote: str(r.officerNote, base.officerNote),
  };
}

async function filePart(file: File | null) {
  if (!file || file.size === 0) return null;
  if (file.size > MAX_FILE_BYTES) throw new Error("file-too-large");
  const buf = Buffer.from(await file.arrayBuffer());
  return {
    inlineData: {
      mimeType: file.type || "application/octet-stream",
      data: buf.toString("base64"),
    },
  };
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Expected form data." }, { status: 400 });
  }
  const text = String(form.get("text") ?? "").slice(0, 2000);
  const lat = Number(form.get("lat"));
  const lng = Number(form.get("lng"));
  const photo = form.get("photo");
  const audio = form.get("audio");

  const apiKey = getGeminiKey();
  if (!apiKey) {
    return NextResponse.json({
      mode: "demo-no-key",
      extracted: demoExtraction(text),
    });
  }

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  try {
    const parts: unknown[] = [
      {
        text: `${PROMPT}\n\nCitizen text: ${text || "(none)"}\nMap pin: ${
          Number.isFinite(lat) && Number.isFinite(lng)
            ? `${lat}, ${lng}`
            : "(not provided)"
        }`,
      },
    ];
    const photoPart = await filePart(photo instanceof File ? photo : null);
    const audioPart = await filePart(audio instanceof File ? audio : null);
    if (photoPart) parts.push(photoPart);
    if (audioPart) parts.push(audioPart);

    // Free-tier limits are tight and 503s are common under load, so retry
    // twice with backoff before asking the citizen to try again.
    let res: Response | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) {
        await new Promise((r) => setTimeout(r, attempt * 3000));
      }
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.2,
            },
          }),
        },
      );
      if (res.ok || (res.status !== 429 && res.status !== 503)) break;
    }
    if (!res) throw new Error("no-response");

    if (res.status === 429) {
      return NextResponse.json(
        {
          error:
            "The free Gemini quota is busy right now. Your report text is saved in the form; please retry in a minute.",
        },
        { status: 429 },
      );
    }
    if (!res.ok) {
      return NextResponse.json(
        { error: `Gemini request failed (${res.status}). Please retry.` },
        { status: 502 },
      );
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ??
      "";
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
    return NextResponse.json({
      mode: "gemini",
      model,
      extracted: coerce(parsed, text),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "file-too-large") {
      return NextResponse.json(
        { error: "Photo or audio is larger than 8 MB." },
        { status: 413 },
      );
    }
    return NextResponse.json(
      { error: "Could not reach Gemini. Please retry." },
      { status: 502 },
    );
  }
}
