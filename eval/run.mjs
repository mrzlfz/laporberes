// Accuracy evaluation against eval/dataset.json (30 synthetic reports).
//
//   GEMINI_API_KEY=... bun eval/run.mjs
//
// Measures category accuracy, agency routing accuracy (deterministic from
// category), urgency exact-match rate, extraction latency, and duplicate
// detection precision/recall using Gemini embeddings at the app threshold
// (same category, within 500 m, cosine >= 0.72). Writes eval/results.json.
import { readFile, writeFile } from "node:fs/promises";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("Set GEMINI_API_KEY first. Never commit a real key.");
  process.exit(1);
}
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const embeddingModel = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
const BASE = "https://generativelanguage.googleapis.com/v1beta";

// Reuse the exact prompt the app sends, parsed from the extract route.
const route = await readFile(new URL("../app/api/extract/route.ts", import.meta.url), "utf8");
const promptMatch = route.match(/const PROMPT = `([\s\S]*?)`;/);
if (!promptMatch) throw new Error("Could not find PROMPT in extract route");
const PROMPT = promptMatch[1].replace(
  "${JSON.stringify(CATEGORIES)}",
  JSON.stringify([
    "flooding", "road_damage", "waste", "street_lighting",
    "water_supply", "public_safety", "other",
  ]),
);

const AGENCIES = {
  flooding: "Public Works & Drainage",
  road_damage: "Public Works & Roads",
  waste: "Environment Agency",
  street_lighting: "Transport & Lighting",
  water_supply: "Water Utility",
  public_safety: "Public Order Agency",
  other: "General Services Desk",
};

// Free-tier rate limits are tight: pace calls and back off on 429/503.
// First live run (2027-01-01) hit 429/503 on 17 of 30 unpaced reports.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(path, payload) {
  let lastStatus = 0;
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await sleep(Math.min(30000, 4000 * 2 ** (attempt - 1)));
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(payload),
    });
    if (res.ok) return res.json();
    lastStatus = res.status;
    if (res.status !== 429 && res.status !== 503) break;
  }
  throw new Error(`${path} -> HTTP ${lastStatus}`);
}

function distanceMeters(a, b) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

const { reports } = JSON.parse(
  await readFile(new URL("./dataset.json", import.meta.url), "utf8"),
);

const rows = [];
for (const report of reports) {
  await sleep(4000);
  const started = Date.now();
  const data = await call(`/models/${model}:generateContent`, {
    contents: [{
      role: "user",
      parts: [{ text: `${PROMPT}\n\nCitizen text: ${report.text}\nMap pin: ${report.lat}, ${report.lng}` }],
    }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
  });
  const latencyMs = Date.now() - started;
  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  let extracted = null;
  try { extracted = JSON.parse(raw); } catch { /* counted as failure below */ }

  let embedding = null;
  if (extracted) {
    const emb = await call(`/models/${embeddingModel}:embedContent`, {
      model: `models/${embeddingModel}`,
      content: { parts: [{ text: `${extracted.title}. ${extracted.summary}` }] },
      taskType: "SEMANTIC_SIMILARITY",
    });
    embedding = emb.embedding?.values ?? null;
  }

  rows.push({ report, extracted, embedding, latencyMs });
  console.log(
    `${report.id} expected=${report.category}/${report.urgency} got=${extracted?.category}/${extracted?.urgency} ${latencyMs}ms`,
  );
}

const total = rows.length;
const categoryOk = rows.filter((r) => r.extracted?.category === r.report.category).length;
const agencyOk = rows.filter(
  (r) => AGENCIES[r.extracted?.category] === AGENCIES[r.report.category],
).length;
const urgencyOk = rows.filter((r) => r.extracted?.urgency === r.report.urgency).length;
const latencies = rows.map((r) => r.latencyMs).sort((a, b) => a - b);

// Duplicate pairs: predicted duplicate vs same deliberate group.
let tp = 0, fp = 0, fn = 0;
for (let i = 0; i < rows.length; i++) {
  for (let j = i + 1; j < rows.length; j++) {
    const a = rows[i], b = rows[j];
    const truth = a.report.group !== null && a.report.group === b.report.group;
    const predicted =
      a.extracted && b.extracted && a.embedding && b.embedding &&
      a.extracted.category === b.extracted.category &&
      distanceMeters(a.report, b.report) <= 500 &&
      cosine(a.embedding, b.embedding) >= 0.72;
    if (predicted && truth) tp++;
    else if (predicted && !truth) fp++;
    else if (!predicted && truth) fn++;
  }
}

const results = {
  evaluatedAt: new Date().toISOString(),
  model,
  embeddingModel,
  reports: total,
  categoryAccuracy: categoryOk / total,
  agencyRoutingAccuracy: agencyOk / total,
  urgencyExactMatch: urgencyOk / total,
  latencyMs: {
    median: latencies[Math.floor(total / 2)],
    p95: latencies[Math.floor(total * 0.95)],
    max: latencies[total - 1],
  },
  duplicates: {
    threshold: 0.72,
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    precision: tp + fp ? tp / (tp + fp) : 1,
    recall: tp + fn ? tp / (tp + fn) : 1,
  },
  failures: rows
    .filter((r) => r.extracted?.category !== r.report.category)
    .map((r) => ({
      id: r.report.id,
      expected: r.report.category,
      got: r.extracted?.category ?? null,
      text: r.report.text,
    })),
};

await writeFile(
  new URL("./results.json", import.meta.url),
  JSON.stringify(results, null, 2) + "\n",
);
console.log(JSON.stringify(results, null, 2));
