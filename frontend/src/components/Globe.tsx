import { geoDistance, geoGraticule10, geoNaturalEarth1, geoOrthographic, geoPath } from 'd3-geo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import { COLOR_ESTADO, ESTADOS, type Estado } from '../lib/format';

export interface CiudadMapa {
  pais: string;
  ciudad: string;
  lat: number;
  lon: number;
  solicitudes: number;
  unidades: number;
  por_estado: Record<Estado, number>;
  /** 'pais': ciudad fuera del catálogo, ubicada en el centro aproximado del país. */
  precision?: 'ciudad' | 'pais';
}

const paises = feature(world as any, (world as any).objects.countries) as any;
const grat = geoGraticule10();
const W = 760;
const H = 440;

function dominante(c: CiudadMapa, filtro?: string): string {
  if (filtro) return COLOR_ESTADO[filtro as Estado];
  let mejor: Estado = 'Pendiente';
  for (const e of ESTADOS) if (c.por_estado[e] > c.por_estado[mejor]) mejor = e;
  return COLOR_ESTADO[mejor];
}

/** Globo 3D / mapa 2D interactivo (sin teselas externas). Los puntos son el centro urbano aproximado, no GPS. */
export function Globe({ ciudades, filtro, seleccion, onSelect, modo, alto = H, rutas = true, enfocar }: { ciudades: CiudadMapa[]; filtro?: string; seleccion?: string; onSelect: (c: CiudadMapa) => void; modo: '3d' | '2d'; alto?: number; rutas?: boolean; enfocar?: string }) {
  const [rot, setRot] = useState<[number, number]>([60, -15]);
  const [zoom, setZoom] = useState(1);
  const arrastre = useRef<{ x: number; y: number; r: [number, number] } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const proj = useMemo(() => {
    if (modo === '2d') return geoNaturalEarth1().fitExtent([[6, 6], [W - 6, alto - 6]], { type: 'Sphere' } as any).scale(((W - 12) / 5.2) * zoom).translate([W / 2, alto / 2]);
    const s = (Math.min(W, alto) / 2 - 12) * zoom;
    return geoOrthographic().scale(s).translate([W / 2, alto / 2]).rotate([rot[0], rot[1]]).clipAngle(90);
  }, [modo, rot, zoom, alto]);
  const path = useMemo(() => geoPath(proj), [proj]);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const f = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => Math.min(4, Math.max(0.8, z * (e.deltaY < 0 ? 1.12 : 0.89))));
    };
    el.addEventListener('wheel', f, { passive: false });
    return () => el.removeEventListener('wheel', f);
  }, []);

  // Al seleccionar una ciudad, el globo gira hacia ella.
  useEffect(() => {
    if (modo !== '3d' || !seleccion) return;
    const c = ciudades.find((x) => `${x.pais}|${x.ciudad}` === seleccion);
    if (c) setRot([-c.lon, Math.max(-60, Math.min(60, -c.lat))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccion, modo]);

  // Al filtrar por país, el globo gira hacia el centro de sus ciudades.
  useEffect(() => {
    if (modo !== '3d' || !enfocar || !ciudades.length) return;
    const lon = ciudades.reduce((a, c) => a + c.lon, 0) / ciudades.length;
    const lat = ciudades.reduce((a, c) => a + c.lat, 0) / ciudades.length;
    setRot([-lon, Math.max(-60, Math.min(60, -lat))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enfocar, ciudades, modo]);

  const centro: [number, number] = [-rot[0], -rot[1]];
  const visible = (c: CiudadMapa) => modo === '2d' || geoDistance([c.lon, c.lat], centro) < Math.PI / 2 - 0.02;
  const polo = proj([0, 90]);
  const maxS = Math.max(1, ...ciudades.map((c) => c.solicitudes));

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${W} ${alto}`}
      className={`h-full w-full touch-none select-none ${modo === '3d' ? 'cursor-grab active:cursor-grabbing' : ''}`}
      role="img"
      aria-label="Mapa de destinos de regalos"
      onPointerDown={(e) => {
        if (modo === '3d') {
          (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
          arrastre.current = { x: e.clientX, y: e.clientY, r: rot };
        }
      }}
      onPointerMove={(e) => {
        const a = arrastre.current;
        if (!a) return;
        const k = 0.35 / zoom;
        setRot([a.r[0] + (e.clientX - a.x) * k, Math.max(-80, Math.min(80, a.r[1] - (e.clientY - a.y) * k))]);
      }}
      onPointerUp={() => (arrastre.current = null)}
    >
      <defs>
        <radialGradient id="mar" cx="40%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#14306b" />
          <stop offset="100%" stopColor="#060f30" />
        </radialGradient>
        <filter id="brillo">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path d={path({ type: 'Sphere' } as any) ?? ''} fill="url(#mar)" stroke="#2c4ea0" strokeWidth={1.2} />
      <path d={path(grat) ?? ''} fill="none" stroke="#1b2f66" strokeWidth={0.4} opacity={0.7} />
      <path d={path(paises) ?? ''} fill="#1c3a74" stroke="#3a64b8" strokeWidth={0.4} />
      {rutas &&
        ciudades.map((c) => {
          const d = path({ type: 'LineString', coordinates: [[0, 90], [c.lon, c.lat]] } as any);
          return d ? <path key={`r-${c.pais}${c.ciudad}`} d={d} fill="none" stroke="#f5c15a" strokeWidth={0.5} opacity={0.22} strokeDasharray="2 3" /> : null;
        })}
      {ciudades.filter(visible).map((c) => {
        const p = proj([c.lon, c.lat]);
        if (!p) return null;
        const id = `${c.pais}|${c.ciudad}`;
        const sel = id === seleccion;
        const r = 3.2 + Math.sqrt(c.solicitudes / maxS) * 6;
        return (
          <g key={id} transform={`translate(${p[0]},${p[1]})`} className="cursor-pointer" onPointerDown={(e) => e.stopPropagation()} onClick={() => onSelect(c)} tabIndex={0} role="button" aria-label={`${c.ciudad}, ${c.pais}: ${c.solicitudes} solicitudes`} onKeyDown={(e) => e.key === 'Enter' && onSelect(c)}>
            {sel && <circle r={r + 6} fill="none" stroke="#fff" strokeWidth={1.5} />}
            <circle r={r} fill={dominante(c, filtro)} fillOpacity={0.9} stroke={c.precision === 'pais' ? '#fff' : '#0a1230'} strokeWidth={c.precision === 'pais' ? 1.5 : 1} strokeDasharray={c.precision === 'pais' ? '2 2' : undefined} filter="url(#brillo)" />
            <title>{`${c.ciudad}, ${c.pais} · ${c.solicitudes} solicitudes · ${c.unidades} unidades${c.precision === 'pais' ? ' · ubicación aproximada (centro del país)' : ''}`}</title>
          </g>
        );
      })}
      {polo && (modo === '2d' || geoDistance([0, 90], centro) < Math.PI / 2) && (
        <g transform={`translate(${polo[0]},${polo[1]})`}>
          <line y1={0} y2={-16} stroke="#e5e7eb" strokeWidth={2} />
          <rect x={0} y={-22} width={58} height={13} rx={2} fill="#d3182f" />
          <text x={4} y={-12} fontSize={8} fontWeight={700} fill="#fff">POLO NORTE</text>
          <circle r={3} fill="#fff" />
        </g>
      )}
    </svg>
  );
}
