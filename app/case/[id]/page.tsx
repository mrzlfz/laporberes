"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { STATUS_LABEL, STATUS_ORDER, type CivicCase } from "@/lib/cases";
import { fetchCase } from "@/lib/store";

export default function CasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [civicCase, setCivicCase] = useState<CivicCase | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetchCase(id)
      .then(setCivicCase)
      .catch(() => setCivicCase(null))
      .finally(() => setLoaded(true));
  }, [id]);

  if (!loaded) return <p>Loading case…</p>;
  if (!civicCase) {
    return (
      <section className="card">
        <h1>Case not found</h1>
        <p>
          <Link href="/">Report a problem</Link>{" "}
          or open a seeded case from the home page.
        </p>
      </section>
    );
  }

  const current = STATUS_ORDER.indexOf(civicCase.status);
  const deadline = new Date(
    new Date(civicCase.createdAt).getTime() + civicCase.slaHours * 3600_000,
  );

  return (
    <section className="card">
      <div className="meta">
        <span className={`badge ${civicCase.urgency}`}>{civicCase.urgency}</span>
        <span className="badge grey">{STATUS_LABEL[civicCase.status]}</span>
        <span className="badge grey">{civicCase.reportCount} citizen reports</span>
      </div>
      <h1>{civicCase.title}</h1>
      <p>{civicCase.summary}</p>
      <dl>
        <dt>Case</dt>
        <dd>{civicCase.id}</dd>
        <dt>Responsible agency</dt>
        <dd>{civicCase.agency}</dd>
        <dt>Affected</dt>
        <dd>{civicCase.affectedPeople}</dd>
        <dt>Location clues</dt>
        <dd>{civicCase.locationClues}</dd>
        <dt>SLA target</dt>
        <dd>
          {civicCase.slaHours} hours, by{" "}
          {deadline.toLocaleString("en-GB", { timeZone: "Asia/Jakarta" })} WIB
        </dd>
      </dl>

      <ol className="timeline">
        {STATUS_ORDER.map((status, i) => (
          <li key={status} className={i <= current ? "done" : ""}>
            <span className="dot" />
            <span>{STATUS_LABEL[status]}</span>
          </li>
        ))}
      </ol>

      <p className="success">{civicCase.citizenReply}</p>
      <div className="actions">
        <Link className="button" href="/">
          Report another problem
        </Link>
        <Link className="button" href="/officer">
          Officer queue (demo)
        </Link>
      </div>
    </section>
  );
}
