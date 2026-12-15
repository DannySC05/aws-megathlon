import { useMemo, useState } from 'react';
import { Globe, type CiudadMapa } from '../components/Globe';
import { Badge, ErrorBox, Spinner, Vacio } from '../components/ui';
import { api } from '../lib/api';
import { COLOR_ESTADO, ESTADOS, ETIQUETA, idCorto, nf } from '../lib/format';
import { useQuery } from '../lib/useQuery';
import { useStore } from '../lib/store';
import type { Lista, Proteccion } from '../types';
import { SolicitudDetalle } from './Solicitudes';

export function Mapa() {
  const santa = useStore((s) => s.usuario?.rol) === 'SANTA';
  const prot = useQuery(() => api.get<Proteccion>('/dashboard/proteccion'), [], { cada: 5_000, activo: santa });
  const [estado, setEstado] = useState('');
  const [pais, setPais] = useState('');
  const [modo, setModo] = useState<'3d' | '2d'>('3d');
  const [rutas, setRutas] = useState(true);
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState<string>();
  const [abierta, setAbierta] = useState<string>();
  const m = useQuery(() => api.get<{ ubicacion: string; ciudades: CiudadMapa[]; sin_ubicacion: { ciudad: string; solicitudes: number }[] }>('/mapa/resumen', { estado, pais }), [estado, pais]);
  const paises = useQuery(() => api.get<{ por_pais: { pais: string }[] }>('/dashboard/operacion'), []);
  const c = m.data?.ciudades.find((x) => `${x.pais}|${x.ciudad}` === sel);
  const lista = useQuery(() => api.get<Lista>('/solicitudes', { pais: c!.pais, ciudad: c!.ciudad, estado, pageSize: 100, orden: 'id_solicitud:asc' }), [sel, estado], { activo: !!c });
  const coincidencias = useMemo(() => (busca.trim() ? (m.data?.ciudades ?? []).filter((x) => `${x.ciudad} ${x.pais}`.toLowerCase().includes(busca.toLowerCase())).slice(0, 6) : []), [busca, m.data]);
  const porPais = useMemo(() => {
    const r = new Map<string, { s: number; u: number }>();
    for (const x of m.data?.ciudades ?? []) r.set(x.pais, { s: (r.get(x.pais)?.s ?? 0) + x.solicitudes, u: (r.get(x.pais)?.u ?? 0) + x.unidades });
    return [...r.entries()].sort((a, b) => b[1].s - a[1].s);
  }, [m.data]);

  if (m.error) return <ErrorBox error={m.error} reintentar={m.recargar} />;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section className="card !p-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-4">
          <h2 className="card-title !mb-0">Mapa mundial de destinos</h2>
          <div className="relative ml-2">
            <input className="input !w-56" placeholder="Buscar ciudad…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar ciudad" />
            {coincidencias.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full rounded-lg border border-noche-600 bg-noche-900 p-1 text-sm shadow-xl">
                {coincidencias.map((x) => <li key={x.ciudad}><button className="w-full rounded px-2 py-1 text-left hover:bg-noche-700" onClick={() => (setSel(`${x.pais}|${x.ciudad}`), setBusca(''))}>{x.ciudad}, {x.pais} <span className="text-xs text-slate-400">· {x.solicitudes}</span></button></li>)}
              </ul>
            )}
          </div>
          <select className="input !w-40" value={pais} onChange={(e) => (setSel(undefined), setPais(e.target.value))} aria-label="Filtrar por país"><option value="">Todos los países</option>{paises.data?.por_pais.map((p) => <option key={p.pais}>{p.pais}</option>)}</select>
          <select className="input !w-44" value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Filtrar por estado"><option value="">Todos los estados</option>{ESTADOS.map((e) => <option key={e} value={e}>{ETIQUETA[e]}</option>)}</select>
          <label className="flex items-center gap-1.5 text-xs text-slate-300"><input type="checkbox" checked={rutas} onChange={(e) => setRutas(e.target.checked)} />Rutas ilustrativas</label>
          <span className="ml-auto flex gap-1"><button className={`btn !min-h-0 !py-1 ${modo === '3d' ? 'btn-primary' : ''}`} onClick={() => setModo('3d')}>Globo 3D</button><button className={`btn !min-h-0 !py-1 ${modo === '2d' ? 'btn-primary' : ''}`} onClick={() => setModo('2d')}>Mapa 2D</button></span>
        </div>
        <div className="relative h-[520px]">
          <ul className="absolute left-3 top-1 z-10 space-y-1 rounded-xl border border-noche-600 bg-noche-900/85 p-2.5 text-xs">{ESTADOS.map((e) => <li key={e} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO[e] }} />{ETIQUETA[e]}</li>)}</ul>
          {(prot.data?.ataques ?? []).some((a) => a.estado !== 'RESUELTO') && (
            <div role="alert" className="absolute right-3 top-1 z-10 animate-pulse rounded-lg border border-red-500 bg-red-950/90 px-3 py-1.5 text-xs font-bold text-red-200">⚠ Ataque en curso: {(prot.data?.ataques ?? []).filter((a) => a.estado !== 'RESUELTO').length} ciudades afectadas</div>
          )}
          {m.data ? <Globe ciudades={m.data.ciudades} filtro={estado} seleccion={sel} onSelect={(x) => setSel(`${x.pais}|${x.ciudad}`)} modo={modo} alto={520} rutas={rutas} enfocar={pais} ataques={prot.data?.ataques ?? []} /> : <Spinner />}
        </div>
        <p className="px-4 pb-3 text-xs text-slate-400">{m.data?.ubicacion} Las líneas son rutas ilustrativas desde el Polo Norte, no seguimiento GPS ni transporte real. Arrastra para girar, rueda para acercar. Borde punteado: ciudad ubicada en el centro de su país.{m.data && m.data.sin_ubicacion.length > 0 && ` Sin ubicación resuelta: ${m.data.sin_ubicacion.map((s) => `${s.ciudad} (${s.solicitudes})`).join(', ')}.`}</p>
      </section>

      <aside className="card min-h-[300px]" aria-live="polite">
        {c ? (
          <>
            <h2 className="text-lg font-bold">{c.ciudad}, {c.pais}</h2>
            {c.precision === 'pais' && <p className="mb-1 text-xs text-orange-300">Ciudad fuera del catálogo: se muestra en el centro aproximado de {c.pais}.</p>}
            <p className="text-sm text-slate-300">{nf.format(c.solicitudes)} solicitudes · {nf.format(c.unidades)} unidades{estado && ` · ${ETIQUETA[estado as keyof typeof ETIQUETA]}`}</p>
            <div className="my-3 flex flex-wrap gap-1.5">{ESTADOS.map((e) => <Badge key={e} color="gris"><span className="h-2 w-2 rounded-full" style={{ background: COLOR_ESTADO[e] }} />{c.por_estado[e]}</Badge>)}</div>
            {lista.cargando ? <Spinner /> : lista.error ? <ErrorBox error={lista.error} /> : lista.data && lista.data.items.length === 0 ? <Vacio texto="Sin solicitudes con ese filtro." /> : (
              <ul className="max-h-[380px] divide-y divide-noche-700 overflow-auto text-sm">
                {lista.data?.items.map((s) => <li key={s.id_solicitud}><button className="flex w-full items-center gap-2 py-2 text-left hover:bg-noche-700/50" onClick={() => setAbierta(s.id_solicitud)}><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR_ESTADO[s.payload.estado_entrega] }} /><span className="w-24 shrink-0 font-mono text-xs" title={s.id_solicitud}>{idCorto(s.id_solicitud)}</span><span className="flex-1 truncate">{s.payload.nombre} {s.payload.apellido} · {s.payload.regalo} ×{s.payload.cantidad}</span></button></li>)}
              </ul>
            )}
          </>
        ) : (
          <>
            <h2 className="card-title">Resumen por país</h2>
            <p className="mb-3 text-sm text-slate-400">Selecciona una ciudad en el mapa o búscala para ver sus solicitudes.</p>
            <ul className="space-y-1.5 text-sm">{porPais.map(([p, v]) => <li key={p} className="flex justify-between"><span>{p}</span><span className="tabular-nums text-slate-400">{v.s} · {v.u} u.</span></li>)}</ul>
          </>
        )}
      </aside>
      {abierta && <SolicitudDetalle id={abierta} onClose={() => setAbierta(undefined)} onCambio={() => { void m.recargar(); void lista.recargar(); }} />}
    </div>
  );
}
