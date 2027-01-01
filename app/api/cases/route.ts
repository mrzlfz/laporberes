import { NextResponse } from "next/server";
import {
  agencyFor,
  findDuplicate,
  type CivicCase,
  type ExtractedCase,
} from "@/lib/cases";
import { cosineSimilarity, embedText } from "@/lib/embedding";
import { listCases, publicCase, saveAllCases } from "@/lib/server-store";

export async function GET() {
  const cases = await listCases();
  return NextResponse.json({ cases: cases.map(publicCase) });
}

type CreateBody = {
  extracted?: ExtractedCase;
  lat?: number;
  lng?: number;
  source?: CivicCase["source"];
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as CreateBody | null;
  const extracted = body?.extracted;
  if (!extracted?.title || !extracted?.category || !extracted?.summary) {
    return NextResponse.json(
      { error: "Missing extracted case fields." },
      { status: 400 },
    );
  }
  const lat = Number(body?.lat) || -6.3275;
  const lng = Number(body?.lng) || 108.3249;

  const embedding = await embedText(`${extracted.title}. ${extracted.summary}`);
  const cases = await listCases();
  const match = findDuplicate(
    extracted,
    lat,
    lng,
    cases,
    embedding.vector,
    cosineSimilarity,
  );

  if (match) {
    const merged: CivicCase = {
      ...match.duplicate,
      reportCount: match.duplicate.reportCount + 1,
    };
    await saveAllCases(cases.map((c) => (c.id === merged.id ? merged : c)));
    return NextResponse.json({
      merged: true,
      duplicateScore: Number(match.score.toFixed(3)),
      duplicateMethod: match.method,
      embeddingSource: embedding.source,
      case: publicCase(merged),
    });
  }

  const created: CivicCase = {
    ...extracted,
    id: `LB-2027-${String(cases.length + 1).padStart(3, "0")}`,
    status: "received",
    agency: agencyFor(extracted.category),
    lat,
    lng,
    reportCount: 1,
    createdAt: new Date().toISOString(),
    slaHours:
      extracted.urgency === "critical" ? 12 : extracted.urgency === "high" ? 24 : 72,
    source: body?.source === "gemini" ? "gemini" : "demo-no-key",
    embedding: embedding.vector,
    embeddingSource: embedding.source,
  };
  await saveAllCases([created, ...cases]);
  return NextResponse.json({
    merged: false,
    embeddingSource: embedding.source,
    case: publicCase(created),
  });
}
