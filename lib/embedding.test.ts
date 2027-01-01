import { describe, expect, test } from "bun:test";
import { cosineSimilarity, localEmbedding } from "./embedding";
import { distanceMeters, findDuplicate, SEED_CASES } from "./cases";

describe("local embedding fallback", () => {
  test("near-duplicate wording scores higher than unrelated wording", () => {
    const a = localEmbedding("Flooded street near the market gate, water covers the road");
    const b = localEmbedding("Street flooded by the market gate, road under water");
    const c = localEmbedding("Broken street light makes the alley dark at night");
    expect(cosineSimilarity(a, b)).toBeGreaterThan(cosineSimilarity(a, c));
  });

  test("identical text has cosine similarity 1", () => {
    const a = localEmbedding("deep pothole on the school route");
    expect(cosineSimilarity(a, a)).toBeCloseTo(1, 6);
  });
});

describe("duplicate detection", () => {
  test("distance between nearby pins is small", () => {
    const d = distanceMeters(
      { lat: -6.3275, lng: 108.3249 },
      { lat: -6.3276, lng: 108.325 },
    );
    expect(d).toBeLessThan(50);
  });

  test("a second flood report at the market merges into the seed case", () => {
    const seed = SEED_CASES.map((c) => ({
      ...c,
      embedding: localEmbedding(`${c.title}. ${c.summary}`),
    }));
    const draft = {
      ...seed[0],
      title: "Market gate street flooded again",
      summary: "Water covers the road in front of the market gate; stalls cannot open.",
    };
    const match = findDuplicate(
      draft,
      -6.32755,
      108.32495,
      seed,
      localEmbedding(`${draft.title}. ${draft.summary}`),
      cosineSimilarity,
    );
    expect(match?.duplicate.id).toBe("LB-2027-001");
    expect(match?.method).toBe("embedding-cosine");
  });
});

test("mismatched embedding dimensions fall back to token overlap", () => {
  const draft = {
    title: "Severe flooding at local market entrance",
    summary: "Flood water blocks the market gate, vendors cannot open stalls.",
    category: "flooding" as const,
    urgency: "high" as const,
    affectedPeople: "vendors",
    locationClues: "market gate",
    evidenceQuality: "strong" as const,
    confidence: 0.95,
    missingInfo: [],
    officerNote: "",
    citizenReply: "",
  };
  const seed = {
    ...SEED_CASES[0],
    embedding: localEmbedding("seed"),
    embeddingSource: "local-hash-fallback" as const,
  };
  const geminiVector = new Array(3072).fill(0.01);
  const found = findDuplicate(
    draft,
    seed.lat,
    seed.lng,
    [seed],
    geminiVector,
    cosineSimilarity,
  );
  expect(found?.method).toBe("token-overlap");
});
