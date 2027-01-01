import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { SEED_CASES, type CivicCase } from "./cases";
import { localEmbedding } from "./embedding";

// File-backed case store for local development and single-instance deploys
// with a persistent volume.
//
// shortcut: JSON file instead of Convex/Supabase so the backend works tonight
// with zero account setup; move to a hosted database before public judging
// if the deploy target has an ephemeral filesystem (see README).

const dataDir =
  process.env.LAPORBERES_DATA_DIR || path.join(process.cwd(), ".data");
const dataFile = path.join(dataDir, "cases.json");

let cache: CivicCase[] | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function seeded(): CivicCase[] {
  return SEED_CASES.map((c) => ({
    ...c,
    embedding: localEmbedding(`${c.title}. ${c.summary}`),
    embeddingSource: "local-hash-fallback" as const,
  }));
}

export async function listCases(): Promise<CivicCase[]> {
  if (cache) return cache;
  try {
    const raw = await readFile(dataFile, "utf8");
    const parsed = JSON.parse(raw) as CivicCase[];
    cache = Array.isArray(parsed) && parsed.length ? parsed : seeded();
  } catch {
    cache = seeded();
    await persist(cache);
  }
  return cache;
}

async function persist(cases: CivicCase[]): Promise<void> {
  const snapshot = JSON.stringify(cases, null, 2);
  writeQueue = writeQueue.then(async () => {
    await mkdir(dataDir, { recursive: true });
    const tmp = `${dataFile}.tmp`;
    await writeFile(tmp, snapshot, "utf8");
    await rename(tmp, dataFile);
  });
  await writeQueue;
}

export async function saveAllCases(cases: CivicCase[]): Promise<void> {
  cache = cases;
  await persist(cases);
}

export function publicCase(c: CivicCase): Omit<CivicCase, "embedding"> {
  const { embedding: _embedding, ...rest } = c;
  return rest;
}
