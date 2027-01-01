import type { CivicCase, ExtractedCase } from "./cases";

// Browser client for the case backend (app/api/cases). Cases now live on the
// server, so a report sent from one device is visible on another.

export async function fetchCases(): Promise<CivicCase[]> {
  const res = await fetch("/api/cases", { cache: "no-store" });
  if (!res.ok) throw new Error("Could not load cases.");
  const data = (await res.json()) as { cases: CivicCase[] };
  return data.cases;
}

export async function fetchCase(id: string): Promise<CivicCase | null> {
  const res = await fetch(`/api/cases/${id}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Could not load the case.");
  const data = (await res.json()) as { case: CivicCase };
  return data.case;
}

export type CreateResult = {
  merged: boolean;
  duplicateScore?: number;
  duplicateMethod?: string;
  embeddingSource: string;
  case: CivicCase;
};

export async function createCase(
  extracted: ExtractedCase,
  lat: number,
  lng: number,
  source: CivicCase["source"],
): Promise<CreateResult> {
  const res = await fetch("/api/cases", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ extracted, lat, lng, source }),
  });
  if (!res.ok) throw new Error("Could not save the case.");
  return (await res.json()) as CreateResult;
}

export async function patchCase(
  id: string,
  patch: { category?: string; status?: CivicCase["status"] },
): Promise<CivicCase> {
  const res = await fetch(`/api/cases/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error("Could not update the case.");
  const data = (await res.json()) as { case: CivicCase };
  return data.case;
}
