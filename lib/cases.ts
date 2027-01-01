export type CaseStatus =
  | "received"
  | "verified"
  | "assigned"
  | "in_progress"
  | "resolved";

export type ExtractedCase = {
  title: string;
  category: string;
  urgency: "low" | "medium" | "high" | "critical";
  summary: string;
  affectedPeople: string;
  locationClues: string;
  evidenceQuality: "weak" | "moderate" | "strong";
  missingInfo: string[];
  confidence: number;
  citizenReply: string;
  officerNote: string;
};

export type CivicCase = ExtractedCase & {
  id: string;
  status: CaseStatus;
  agency: string;
  lat: number;
  lng: number;
  reportCount: number;
  createdAt: string;
  slaHours: number;
  source: "gemini" | "demo-no-key" | "seed";
  // Server-side only; stripped before cases are sent to the browser.
  embedding?: number[];
  embeddingSource?: "gemini-embedding" | "local-hash-fallback";
};

export const AGENCIES: Record<string, string> = {
  flooding: "Public Works & Drainage",
  road_damage: "Public Works & Roads",
  waste: "Environment Agency",
  street_lighting: "Transport & Lighting",
  water_supply: "Water Utility",
  public_safety: "Public Order Agency",
  other: "General Services Desk",
};

export function agencyFor(category: string): string {
  return AGENCIES[category] ?? AGENCIES.other;
}

export const STATUS_LABEL: Record<CaseStatus, string> = {
  received: "Received",
  verified: "Verified",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Resolved",
};

export const STATUS_ORDER: CaseStatus[] = [
  "received",
  "verified",
  "assigned",
  "in_progress",
  "resolved",
];

// Synthetic demo cases for a fictional district. No real citizen data.
export const SEED_CASES: CivicCase[] = [
  {
    id: "LB-2027-001",
    title: "Flooded street near the market gate",
    category: "flooding",
    urgency: "high",
    summary:
      "Water covers the road in front of the market gate after heavy rain. Motorbikes are turning back and stalls cannot open.",
    affectedPeople: "Market traders and road users",
    locationClues: "In front of the market gate, near the drainage channel",
    evidenceQuality: "strong",
    missingInfo: [],
    confidence: 0.92,
    citizenReply:
      "Terima kasih, laporan banjir di depan gerbang pasar sudah kami terima dan diteruskan ke Dinas Pekerjaan Umum. Anda dapat memantau progresnya di halaman ini.",
    officerNote:
      "Verify drainage blockage at the market gate channel; deploy pump if water exceeds 30 cm.",
    status: "assigned",
    agency: AGENCIES.flooding,
    lat: -6.3275,
    lng: 108.3249,
    reportCount: 5,
    createdAt: "2027-01-01T08:10:00+07:00",
    slaHours: 24,
    source: "seed",
  },
  {
    id: "LB-2027-002",
    title: "Deep pothole on the school route",
    category: "road_damage",
    urgency: "medium",
    summary:
      "A deep pothole has opened on the road children use to reach school. Two motorbikes nearly fell this morning.",
    affectedPeople: "Students and parents",
    locationClues: "Beside the elementary school fence",
    evidenceQuality: "moderate",
    missingInfo: ["Exact distance from the school gate"],
    confidence: 0.84,
    citizenReply:
      "Terima kasih, laporan lubang jalan di jalur sekolah sudah kami terima dan menunggu verifikasi petugas.",
    officerNote: "Inspect and patch; consider temporary signage given school traffic.",
    status: "received",
    agency: AGENCIES.road_damage,
    lat: -6.3312,
    lng: 108.3187,
    reportCount: 2,
    createdAt: "2027-01-01T09:40:00+07:00",
    slaHours: 72,
    source: "seed",
  },
  {
    id: "LB-2027-003",
    title: "Uncollected waste pile blocking the alley",
    category: "waste",
    urgency: "medium",
    summary:
      "Household waste has piled up for a week and now blocks half the alley. The smell reaches nearby homes.",
    affectedPeople: "Alley residents",
    locationClues: "Behind the community hall",
    evidenceQuality: "strong",
    missingInfo: [],
    confidence: 0.9,
    citizenReply:
      "Terima kasih, laporan tumpukan sampah sudah diverifikasi dan dijadwalkan untuk diangkut.",
    officerNote: "Schedule pickup and check why the regular route was missed.",
    status: "in_progress",
    agency: AGENCIES.waste,
    lat: -6.3221,
    lng: 108.3305,
    reportCount: 3,
    createdAt: "2026-12-31T15:05:00+07:00",
    slaHours: 48,
    source: "seed",
  },
];

const STOP = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "near", "with",
  "yang", "di", "dan", "ke", "dari", "ini", "itu", "ada", "sudah",
]);

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Duplicate = same category, within 500 m, and similar meaning. Meaning is
// measured by embedding cosine similarity when both vectors exist (Gemini
// embeddings with a key, local hash fallback without); token overlap is the
// last-resort check for seed cases that have no stored vector yet.
export function findDuplicate(
  draft: ExtractedCase,
  lat: number,
  lng: number,
  cases: CivicCase[],
  embedding?: number[],
  cosine?: (a: number[], b: number[]) => number,
): { duplicate: CivicCase; score: number; method: string } | null {
  const mine = tokens(`${draft.title} ${draft.summary}`);
  let best: CivicCase | null = null;
  let bestScore = 0;
  let bestMethod = "token-overlap";
  for (const c of cases) {
    if (c.status === "resolved" || c.category !== draft.category) continue;
    if (distanceMeters({ lat, lng }, c) > 500) continue;
    let score: number;
    let method: string;
    // Vectors from different embedding models are not comparable (seed cases
    // carry local-hash vectors, live reports carry Gemini vectors); fall back
    // to token overlap when dimensions differ.
    if (
      embedding?.length &&
      c.embedding?.length &&
      embedding.length === c.embedding.length &&
      cosine
    ) {
      score = cosine(embedding, c.embedding);
      method = "embedding-cosine";
      if (score < 0.72) continue;
    } else {
      const theirs = tokens(`${c.title} ${c.summary}`);
      const shared = [...mine].filter((w) => theirs.has(w)).length;
      score = shared / Math.max(1, Math.min(mine.size, theirs.size));
      method = "token-overlap";
      if (score < 0.35) continue;
    }
    if (score > bestScore) {
      bestScore = score;
      best = c;
      bestMethod = method;
    }
  }
  return best ? { duplicate: best, score: bestScore, method: bestMethod } : null;
}
