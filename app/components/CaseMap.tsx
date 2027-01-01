"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import { STATUS_LABEL, type CivicCase } from "@/lib/cases";
import "leaflet/dist/leaflet.css";

const URGENCY_COLOR: Record<CivicCase["urgency"], string> = {
  critical: "#b91c1c",
  high: "#dc2626",
  medium: "#d97706",
  low: "#0b6e4f",
};

// Supporting surface only: the product is the report-to-resolution workflow,
// the map just shows where verified cases sit. Pins are coloured by urgency
// and sized by how many citizens reported the same problem.
export default function CaseMap({
  cases,
  height = 380,
}: {
  cases: CivicCase[];
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;
      if (!mapRef.current) {
        mapRef.current = L.map(containerRef.current, {
          scrollWheelZoom: false,
        }).setView([-6.3275, 108.3249], 14);
        L.tileLayer(
          "https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
          {
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
            maxZoom: 19,
          },
        ).addTo(mapRef.current);
      }
      const map = mapRef.current;
      map.eachLayer((layer) => {
        if ((layer as { _url?: string })._url) return;
        map.removeLayer(layer);
      });
      const bounds: [number, number][] = [];
      for (const c of cases) {
        bounds.push([c.lat, c.lng]);
        const size = 14 + Math.min(18, c.reportCount * 3);
        const icon = L.divIcon({
          className: "case-pin",
          html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;background:${URGENCY_COLOR[c.urgency]};color:#fff;font-size:11px;font-weight:700;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)">${c.reportCount}</span>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        L.marker([c.lat, c.lng], { icon })
          .addTo(map)
          .bindPopup(
            `<strong>${c.title}</strong><br>${c.id} · ${STATUS_LABEL[c.status]} · ${c.reportCount} reports<br>${c.agency}<br><a href="/case/${c.id}">Track this case</a>`,
          );
      }
      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [36, 36] });
      } else if (bounds.length === 1) {
        map.setView(bounds[0], 15);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cases]);

  useEffect(
    () => () => {
      mapRef.current?.remove();
      mapRef.current = null;
    },
    [],
  );

  return (
    <div
      ref={containerRef}
      style={{ height, width: "100%", borderRadius: 12, zIndex: 0 }}
      role="img"
      aria-label={`Map of ${cases.length} verified cases in the demo district`}
    />
  );
}
