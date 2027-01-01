import { NextResponse } from "next/server";
import {
  agencyFor,
  STATUS_ORDER,
  type CaseStatus,
  type CivicCase,
} from "@/lib/cases";
import { listCases, publicCase, saveAllCases } from "@/lib/server-store";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const found = (await listCases()).find((c) => c.id === id);
  if (!found) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }
  return NextResponse.json({ case: publicCase(found) });
}

// Officer update. Public demo mode: no login, clearly labelled in the UI.
// Only category and status may change; evidence fields stay as reported.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as {
    category?: string;
    status?: string;
  } | null;
  const cases = await listCases();
  const found = cases.find((c) => c.id === id);
  if (!found) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }
  const patch: Partial<CivicCase> = {};
  if (body?.category) {
    patch.category = body.category;
    patch.agency = agencyFor(body.category);
  }
  if (body?.status && STATUS_ORDER.includes(body.status as CaseStatus)) {
    patch.status = body.status as CaseStatus;
  }
  const updated = { ...found, ...patch };
  await saveAllCases(cases.map((c) => (c.id === id ? updated : c)));
  return NextResponse.json({ case: publicCase(updated) });
}
