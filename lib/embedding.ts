import { getGeminiKey } from "./gemini-key";
// Embedding for duplicate detection.
//
// With GEMINI_API_KEY set, this calls the Gemini embedding model server-side.
// Without a key it falls back to a deterministic local hash embedding so the
// duplicate pipeline can be developed and tested offline. The fallback is
// labelled in API responses and must never be presented as Gemini output.

export type EmbeddingResult = {
  vector: number[];
  source: "gemini-embedding" | "local-hash-fallback";
  model: string;
};

const LOCAL_DIMS = 128;

function hashToken(token: string): number {
  let h = 2166136261;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function localEmbedding(text: string): number[] {
  const vector = new Array<number>(LOCAL_DIMS).fill(0);
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  for (const word of words) {
    const h = hashToken(word);
    vector[h % LOCAL_DIMS] += h % 2 === 0 ? 1 : -1;
    // Character trigrams make near-duplicate wording land close together.
    for (let i = 0; i + 3 <= word.length; i++) {
      const t = hashToken(word.slice(i, i + 3));
      vector[t % LOCAL_DIMS] += 0.35;
    }
  }
  const norm = Math.sqrt(vector.reduce((s, v) => s + v * v, 0)) || 1;
  return vector.map((v) => v / norm);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export async function embedText(text: string): Promise<EmbeddingResult> {
  const apiKey = getGeminiKey();
  const model = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
  if (!apiKey) {
    return {
      vector: localEmbedding(text),
      source: "local-hash-fallback",
      model: "local-hash-128",
    };
  }
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model: `models/${model}`,
          content: { parts: [{ text }] },
          taskType: "SEMANTIC_SIMILARITY",
        }),
      },
    );
    if (!res.ok) throw new Error(`embedding ${res.status}`);
    const data = (await res.json()) as {
      embedding?: { values?: number[] };
    };
    const values = data.embedding?.values;
    if (!values?.length) throw new Error("embedding empty");
    return { vector: values, source: "gemini-embedding", model };
  } catch {
    // Quota or network failure must not lose a citizen report. Fall back
    // locally and label it, so duplicate detection still runs.
    return {
      vector: localEmbedding(text),
      source: "local-hash-fallback",
      model: "local-hash-128",
    };
  }
}
