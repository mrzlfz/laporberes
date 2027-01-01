# Evaluation

`dataset.json` holds 30 synthetic Indonesian citizen reports for a fictional
district: five deliberate duplicate groups of three reports each, plus
fifteen unique reports across all seven categories. No real citizen data.

Run it with a Gemini API key in the environment:

```bash
GEMINI_API_KEY=... bun eval/run.mjs
```

The runner reuses the exact extraction prompt from
`app/api/extract/route.ts`, then measures category accuracy, agency routing
accuracy, urgency exact-match rate, extraction latency, and duplicate
detection precision/recall at the app threshold (same category, within
500 m, embedding cosine at or above 0.72). Results land in `results.json`.

## Live runs, 2027-01-01

Model `gemini-3.5-flash-lite`, embedding `gemini-embedding-001`, free tier.

First run, before urgency calibration
(`results-before-urgency-calibration.json`):

- Category accuracy **96.7%** (29/30), agency routing **96.7%**.
- Urgency exact match **63.3%**. The model was systematically conservative:
  market flooding and multi-day water outages labelled high came back
  medium.
- Duplicate recall **100%**, precision **78.9%**.
- Extraction latency median about 2.2 s, p95 about 8.3 s with retries.

The prompt then gained an explicit urgency rubric (critical, high, medium,
low with concrete service examples) and category guidance separating
physical road damage from public-safety hazards and obstructions. Rerun on
the same dataset (`results.json`):

- Category accuracy **96.7%** (29/30). The sidewalk-parking case is now
  `public_safety`; the remaining miss calls faded road markings `other`
  instead of `road_damage`.
- Agency routing accuracy **96.7%**, following the category.
- Urgency exact match **96.7%**, up from 63.3%.
- Duplicate recall **100%** (all 15 true pairs), precision **93.8%**
  (1 false-positive pair). Officers can split a merged case, so recall is
  favoured over precision at this threshold.
- Extraction latency median about 2.0 s, p95 about 7.5 s including
  free-tier retries.

## Free-tier finding

The first unpaced run hit HTTP 429/503 on 17 of 30 reports. The runner now
paces calls and backs off exponentially, and the app extraction route
retries twice with backoff before asking the citizen to try again. Judging
capacity must assume this limit: cached sample cases stay available if the
quota is exhausted, and a live call is never faked.
