"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const CaseMap = dynamic(() => import("./components/CaseMap"), {
  ssr: false,
  loading: () => <p className="hint">Loading map…</p>,
});
import {
  STATUS_LABEL,
  type CivicCase,
  type ExtractedCase,
} from "@/lib/cases";
import { createCase, fetchCases, type CreateResult } from "@/lib/store";

type Result = CreateResult & { mode: string };

export default function Home() {
  const [cases, setCases] = useState<CivicCase[]>([]);
  const [text, setText] = useState(
    "Banjir di depan gerbang pasar, air setinggi betis, motor tidak bisa lewat dan pedagang tidak bisa buka.",
  );
  const [lat, setLat] = useState("-6.3275");
  const [lng, setLng] = useState("108.3249");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const photoRef = useRef<HTMLInputElement>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");

  useEffect(() => {
    fetchCases().then(setCases).catch(() => setCases([]));
  }, []);

  async function toggleRecord() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = () => {
        setAudioBlob(new Blob(chunks.current, { type: rec.mimeType }));
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("Microphone is not available. You can type the report instead.");
    }
  }

  function useMyLocation() {
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
      },
      () => setError("Location is not available. The demo pin stays as is."),
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const form = new FormData();
      form.set("text", text);
      form.set("lat", lat);
      form.set("lng", lng);
      const photo = photoRef.current?.files?.[0];
      if (photo) form.set("photo", photo);
      if (audioBlob) form.set("audio", audioBlob, "voice-note.webm");

      const res = await fetch("/api/extract", { method: "POST", body: form });
      const data = (await res.json()) as {
        mode?: string;
        extracted?: ExtractedCase;
        error?: string;
      };
      if (!res.ok || !data.extracted) {
        throw new Error(data.error || "Extraction failed. Please retry.");
      }
      const extracted = data.extracted;
      const latNum = Number(lat) || -6.3275;
      const lngNum = Number(lng) || 108.3249;
      const saved = await createCase(
        extracted,
        latNum,
        lngNum,
        data.mode === "gemini" ? "gemini" : "demo-no-key",
      );
      setCases(await fetchCases());
      setResult({ ...saved, mode: data.mode ?? "gemini" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const shown = result?.case;

  return (
    <>
      <section className="hero">
        <p className="eyebrow">Communities &amp; Daily Life</p>
        <h1>Report it the way you already talk. We turn it into a case that gets resolved.</h1>
        <p>
          Send a photo, a voice note, and a pin. Gemini drafts a structured
          public-service case, similar reports merge into one, an officer
          approves it, and you track it until it is done. No account needed.
        </p>
        <div className="stats" aria-label="Measured accuracy on synthetic reports">
          <div><strong>96.7%</strong><span>category accuracy</span></div>
          <div><strong>96.7%</strong><span>urgency exact match</span></div>
          <div><strong>100%</strong><span>duplicate recall</span></div>
          <div><strong>~2s</strong><span>median extraction</span></div>
        </div>
        <ol className="steps">
          <li><strong>1. Report</strong> Photo, voice note, pin. Indonesian is fine.</li>
          <li><strong>2. Verify</strong> Gemini drafts, duplicates merge, an officer approves.</li>
          <li><strong>3. Resolve</strong> Routed to the right agency with an SLA you can track.</li>
        </ol>
      </section>

      <div className="grid">
        <form className="card" onSubmit={submit}>
          <h2>Report a problem</h2>
          <label htmlFor="text">What happened? (Indonesian is fine)</label>
          <textarea
            id="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            required
          />
          <label htmlFor="photo">Photo evidence</label>
          <input
            id="photo"
            type="file"
            accept="image/*"
            ref={photoRef}
            onChange={(e) => {
              const file = e.target.files?.[0];
              setPhotoPreview(file ? URL.createObjectURL(file) : "");
            }}
          />
          {photoPreview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoPreview}
              alt="Your photo evidence"
              className="photo-preview"
            />
          )}
          <label>Voice note</label>
          <div className="actions" style={{ marginTop: 0 }}>
            <button type="button" onClick={toggleRecord}>
              {recording ? "Stop recording" : audioBlob ? "Record again" : "Record voice note"}
            </button>
            {audioBlob && <span className="badge">Voice note attached</span>}
          </div>
          <div className="row">
            <div>
              <label htmlFor="lat">Latitude</label>
              <input id="lat" type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} />
            </div>
            <div>
              <label htmlFor="lng">Longitude</label>
              <input id="lng" type="number" step="any" value={lng} onChange={(e) => setLng(e.target.value)} />
            </div>
          </div>
          <p className="hint">
            Demo pin is set near the fictional district market.{" "}
            <button type="button" onClick={useMyLocation} style={{ padding: "2px 10px" }}>
              Use my location
            </button>
          </p>
          <div className="actions">
            <button className="primary" type="submit" disabled={busy}>
              {busy ? "Gemini is reading your report…" : "Send report"}
            </button>
          </div>
          {error && <p className="error">{error}</p>}
          {result && shown && (
            <div className="success">
              <strong>
                {result.merged
                  ? `Merged into existing case ${shown.id} — now ${shown.reportCount} citizen reports.`
                  : `Case ${shown.id} created.`}
              </strong>
              <p>
                {shown.title} · {shown.agency} · urgency {shown.urgency} ·{" "}
                {result.mode === "gemini"
                  ? "extracted live by Gemini"
                  : "demo extraction (no API key connected yet)"}
                {result.merged && result.duplicateScore !== undefined
                  ? ` · duplicate similarity ${result.duplicateScore} (${result.duplicateMethod}, ${result.embeddingSource})`
                  : ""}
              </p>
              <p>{shown.citizenReply}</p>
              <Link className="button primary" href={`/case/${shown.id}`}>
                Track this case
              </Link>
            </div>
          )}
        </form>

        <section className="card">
          <h2>Verified cases in the demo district</h2>
          <div className="case-list">
            {cases.map((c) => (
              <article className="case-item" key={c.id}>
                <div className="meta">
                  <span className={`badge ${c.urgency}`}>{c.urgency}</span>
                  <span className="badge grey">{STATUS_LABEL[c.status]}</span>
                  <span className="badge grey">{c.reportCount} reports</span>
                </div>
                <h3>
                  <Link href={`/case/${c.id}`}>{c.title}</Link>
                </h3>
                <p>
                  {c.id} · {c.agency}
                </p>
              </article>
            ))}
          </div>
          <p className="hint">
            Officers review every AI draft before publication.{" "}
            <Link href="/officer">Open the officer queue (demo)</Link>
          </p>
        </section>
      </div>

      <section className="card map-card">
        <h2>Where the verified cases are</h2>
        <p className="hint">
          Pin colour is urgency, the number is how many citizens reported the
          same problem. Duplicates become evidence of scale, not extra
          tickets.
        </p>
        <CaseMap cases={cases} />
      </section>
    </>
  );
}
