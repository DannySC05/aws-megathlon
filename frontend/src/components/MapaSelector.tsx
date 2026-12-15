import { geoMercator, geoPath, geoGraticule10 } from 'd3-geo';
import { useMemo } from 'react';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';

const paises = feature(world as any, (world as any).objects.countries) as any;
const W = 520;
const H = 260;

/**
 * Mapa pequeño para marcar con un clic dónde está una ciudad nueva.
 * Se centra en el país (si se conoce) para que el clic sea preciso; si no, muestra el mundo.
 */
export function MapaSelector({ centro, valor, onChange }: { centro?: { lat: number; lon: number } | null; valor?: { lat: number; lon: number }; onChange: (p: { lat: number; lon: number }) => void }) {
  const proj = useMemo(() => {
    const p = geoMercator().center([centro?.lon ?? 0, Math.max(-70, Math.min(75, centro?.lat ?? 15))]).translate([W / 2, H / 2]);
    return p.scale(centro ? 550 : 80);
  }, [centro]);
  const path = useMemo(() => geoPath(proj), [proj]);
  const punto = valor ? proj([valor.lon, valor.lat]) : null;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-44 w-full cursor-crosshair rounded-lg border border-noche-600 bg-[#0b1a44]"
      role="img"
      aria-label="Mapa para marcar la ubicación de la ciudad"
      onClick={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * W;
        const y = ((e.clientY - r.top) / r.height) * H;
        const ll = proj.invert?.([x, y]);
        if (ll) onChange({ lat: Math.round(ll[1] * 1e4) / 1e4, lon: Math.round(ll[0] * 1e4) / 1e4 });
      }}
    >
      <path d={path(geoGraticule10()) ?? ''} fill="none" stroke="#1b2f66" strokeWidth={0.5} />
      <path d={path(paises) ?? ''} fill="#1c3a74" stroke="#4a74c8" strokeWidth={0.6} />
      {centro && !punto && (() => { const c = proj([centro.lon, centro.lat]); return c ? <circle cx={c[0]} cy={c[1]} r={4} fill="none" stroke="#9fb4e0" strokeDasharray="2 2" /> : null; })()}
      {punto && (
        <g transform={`translate(${punto[0]},${punto[1]})`}>
          <circle r={9} fill="#d3182f" fillOpacity={0.25} />
          <circle r={4.5} fill="#d3182f" stroke="#fff" strokeWidth={1.5} />
        </g>
      )}
    </svg>
  );
}
