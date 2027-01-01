# Deploying LaporBeres

Public demo for the Gemini API New Year Virtual Hackathon. The live URL must
be testable immediately, with no paywall and no login wall.

## Target

- Host: the owner's VPS through Dokploy, as its own app, separate from any
  other project on that server.
- Proposed domain: `laporberes.mrzlfz.my.id` (Cloudflare DNS-only A record to
  the VPS, Let's Encrypt through Traefik, same pattern as existing apps).
- Image: built from this repo's `Dockerfile` (Bun, Next.js standalone).
- Data: persistent volume mounted at `/data` for the JSON case store
  (`LAPORBERES_DATA_DIR=/data` is baked into the image).

## Environment variables

Set these in Dokploy, never in the repo:

```text
GEMINI_API_KEY=<paste the free-tier key from Google AI Studio>
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
```

Without `GEMINI_API_KEY` the app still runs, but extraction and embeddings
fall back to clearly labelled demo mode. For judging, the key must be set:
verify with `GET /api/health`, which reports `geminiConfigured: true`
without exposing the key.

## Steps

1. Create the Dokploy application from the public GitHub repo
   `mrzlfz/laporberes`, branch `main`, build type Dockerfile.
2. Add the environment variables above.
3. Add a volume mount: host path or named volume to `/data`.
4. Add the domain `laporberes.mrzlfz.my.id` with HTTPS enabled, and create
   the matching Cloudflare DNS-only A record to the VPS.
5. Deploy, then verify:
   - `GET https://laporberes.mrzlfz.my.id/api/health` returns
     `{"ok":true,"geminiConfigured":true}`.
   - The home page loads without login, the map tiles render, and a test
     report in Indonesian returns a live Gemini extraction (the result card
     says "extracted live by Gemini", not demo mode).
   - A second similar report merges into the first case.
   - The officer queue approves a draft and the tracking page reflects it.
6. Reset demo data before judging if test cases pollute the queue: clear
   `/data/cases.json` on the volume and restart; the app reseeds the three
   synthetic cases.

## Free-tier guardrails

- One multimodal extraction call per report, small Flash-Lite model,
  8 MB upload cap, server retry with backoff on HTTP 429/503.
- If quota is exhausted during judging, seeded verified cases and the map
  stay readable and the form explains the quota state honestly. A live
  Gemini call is never faked.

## Rollback

Redeploy the previous image or commit from Dokploy. Case data on the volume
is untouched by image rollbacks.
