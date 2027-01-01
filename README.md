# LaporBeres

Turn a citizen's photo and voice note into a verified, routed, trackable
public-service case.

Built during **Build the future with the Gemini API: New Year Virtual
Hackathon** (Google DeepMind × Cerebral Valley), focus area Communities &
Daily Life. Demo district and reports are synthetic; no real citizen data.

## How it works

1. A citizen sends a photo, a voice note, text, and a map pin — no account.
2. Gemini reads them together and drafts a structured case: category,
   urgency, affected people, location clues, evidence quality, missing
   information, and a confidence score.
3. Similar open reports nearby merge into one case, so duplicates become
   evidence of scale instead of extra workload.
4. An officer approves or corrects the AI draft in the queue. Nothing is
   published before human approval.
5. The citizen gets a plain-language reply and a public tracking page with
   an SLA timeline.

## Where Gemini is called

All Gemini calls are server-side:

- [`app/api/extract/route.ts`](app/api/extract/route.ts) — one multimodal
  `generateContent` request sends the photo, audio, text, and coordinates to
  a Gemini Flash-class model with a JSON response schema. The response is
  validated and coerced in code before it can create a case.
- [`lib/embedding.ts`](lib/embedding.ts) — Gemini embeddings
  (`embedContent`, semantic-similarity task) power duplicate detection in
  [`app/api/cases/route.ts`](app/api/cases/route.ts): same category, within
  500 m, and cosine similarity at or above 0.72 merges a report into the
  open case instead of creating a new ticket.
- Routing, SLA timers, and status changes are deterministic application
  code. The model never executes actions itself.
- The API key is read from `GEMINI_API_KEY` on the server only. It is never
  sent to the browser and must never be committed.

Without a key the app runs in a clearly labelled demo mode: extraction uses
simple keyword rules and duplicate detection uses a deterministic local hash
embedding, both named as fallbacks in API responses. Connect a key for live
Gemini extraction and embeddings.

## Backend

Cases live on the server (`app/api/cases`), so a report sent from one device
is visible on another and officers update the same records citizens track.
Storage is a JSON file under `.data/` (override with `LAPORBERES_DATA_DIR`),
seeded with three synthetic cases. Embeddings are stored server-side and
stripped from browser responses.

## Run locally

```bash
bun install
cp .env.example .env.local   # add your GEMINI_API_KEY from Google AI Studio
bun run dev
```

Open http://localhost:3000.

Checks:

```bash
bun run typecheck
bun run build
```

## Measured accuracy

On 30 synthetic Indonesian reports ([`eval/`](eval/README.md)), live on the
free tier with `gemini-3.5-flash-lite`: category accuracy 96.7%, agency
routing 96.7%, urgency exact match 96.7% after prompt calibration (63.3%
before), duplicate recall 100% at precision 93.8%, median extraction about
2.0 seconds.

## Free-tier design

- Small Flash-class model by default (`GEMINI_MODEL`), one multimodal call
  per report instead of separate transcription and extraction calls.
- 8 MB upload cap, honest HTTP 429 messaging, no retry storms.
- Synthetic demo data only, because free-tier prompts may be used by Google
  to improve its products.

## Disclosure

- Product, prompts, schemas, and Gemini integration were built during the
  hackathon window.
- Open-source libraries: Next.js, React, React DOM, TypeScript, Leaflet with OpenStreetMap and CARTO basemap tiles.
- AI coding assistants were used during development, as allowed by the
  event. Runtime AI functionality is Gemini only; no other AI API is used.
- Current shortcut: the case store is a JSON file, which needs a persistent
  volume or a single long-lived instance. Before public judging, either
  deploy with persistent storage or move the store behind the same API
  routes to Convex/Supabase if the host filesystem is ephemeral.
