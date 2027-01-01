"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AGENCIES,
  STATUS_LABEL,
  STATUS_ORDER,
  type CaseStatus,
  type CivicCase,
} from "@/lib/cases";
import { fetchCases, patchCase } from "@/lib/store";

const URGENCY_RANK = { critical: 0, high: 1, medium: 2, low: 3 } as const;

export default function OfficerPage() {
  const [cases, setCases] = useState<CivicCase[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");

  useEffect(() => {
    fetchCases()
      .then((loaded) => {
        setCases(loaded);
        setSelectedId(loaded[0]?.id ?? "");
      })
      .catch(() => setCases([]));
  }, []);

  const sorted = [...cases].sort(
    (a, b) =>
      URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] ||
      b.reportCount - a.reportCount,
  );
  const selected = cases.find((c) => c.id === selectedId) ?? sorted[0];

  async function update(
    id: string,
    patch: { category?: string; status?: CaseStatus },
  ) {
    const updated = await patchCase(id, patch);
    setCases((prev) => prev.map((c) => (c.id === id ? updated : c)));
  }

  if (!selected) return <p>Loading cases…</p>;

  return (
    <>
      <section className="hero">
        <p className="eyebrow">Officer queue · public demo mode</p>
        <h1>Approve the AI draft. Do not retype the citizen.</h1>
        <p>
          Every case below was drafted by Gemini from a photo, voice note, and
          pin. Nothing is published until an officer approves or corrects it.
        </p>
      </section>

      <div className="queue">
        <div className="case-list">
          {sorted.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`case-item ${c.id === selected.id ? "selected" : ""}`}
              onClick={() => setSelectedId(c.id)}
            >
              <span className="meta">
                <span className={`badge ${c.urgency}`}>{c.urgency}</span>
                <span className="badge grey">{STATUS_LABEL[c.status]}</span>
                <span className="badge grey">{c.reportCount} reports</span>
              </span>
              <h3>{c.title}</h3>
              <p>
                {c.id} · {c.agency} · SLA {c.slaHours}h
              </p>
            </button>
          ))}
        </div>

        <section className="card">
          <div className="meta">
            <span className={`badge ${selected.urgency}`}>{selected.urgency}</span>
            <span className="badge grey">
              AI confidence {Math.round(selected.confidence * 100)}%
            </span>
            <span className="badge grey">
              evidence {selected.evidenceQuality}
            </span>
            <span className="badge grey">
              {selected.source === "gemini" ? "Gemini live" : selected.source}
            </span>
          </div>
          <h2>{selected.title}</h2>
          <p>{selected.summary}</p>
          <dl>
            <dt>Case</dt>
            <dd>{selected.id}</dd>
            <dt>Affected</dt>
            <dd>{selected.affectedPeople}</dd>
            <dt>Location clues</dt>
            <dd>{selected.locationClues}</dd>
            <dt>Pin</dt>
            <dd>
              {selected.lat.toFixed(5)}, {selected.lng.toFixed(5)}
            </dd>
            <dt>Officer note</dt>
            <dd>{selected.officerNote}</dd>
            <dt>Citizen reply</dt>
            <dd>{selected.citizenReply}</dd>
            {selected.missingInfo.length > 0 && (
              <>
                <dt>Missing info</dt>
                <dd>{selected.missingInfo.join("; ")}</dd>
              </>
            )}
          </dl>

          <label htmlFor="category">Category</label>
          <select
            id="category"
            value={selected.category}
            onChange={(e) =>
              update(selected.id, { category: e.target.value })
            }
          >
            {Object.keys(AGENCIES).map((key) => (
              <option key={key} value={key}>
                {key.replaceAll("_", " ")} → {AGENCIES[key]}
              </option>
            ))}
          </select>

          <label htmlFor="status">Status</label>
          <select
            id="status"
            value={selected.status}
            onChange={(e) =>
              update(selected.id, { status: e.target.value as CaseStatus })
            }
          >
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>

          <div className="actions">
            <button
              className="primary"
              type="button"
              onClick={() =>
                update(selected.id, {
                  status:
                    selected.status === "received" ? "verified" : "assigned",
                })
              }
            >
              Approve draft
            </button>
            <Link className="button" href={`/case/${selected.id}`}>
              Public tracking page
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
