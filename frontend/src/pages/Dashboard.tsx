import { useState } from 'react';
import { Globe, type CiudadMapa } from '../components/Globe';
import { Badge, ErrorBox, Spinner, Vacio } from '../components/ui';
import { api } from '../lib/api';
import { COLOR_ESTADO, ESTADOS, ETIQUETA, fechaHora, hace, idCorto, nf } from '../lib/format';
import { useStore } from '../lib/store';
import { useQuery } from '../lib/useQuery';
import type { DashOp, Lista, Proteccion } from '../types';

function Kpi({ titulo, valor, sub, color, icono }: { titulo: string; valor: string; sub: string; color: string; icono: string }) {
  return (
    <div className={`card flex items-center gap-4 border-t-2 ${color}`}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/5 text-2xl">{icono}</span>
      <div className="min-w-0">
        <p className="truncate text-xs text-slate-300">{titulo}</p>
        <p className="text-3xl font-extrabold tabular-nums leading-tight">{valor}</p>
        <p className="text-xs leading-snug text-slate-400">{sub}</p>
      </div>
    </div>
  );
}

export function Donut({ datos, total }: { datos: { color: string; valor: number; etiqueta: string }[]; total: number }) {
  const R = 52;
  const C = 2 * Math.PI * R;
  let acum = 0;
  return (
    <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0" role="img" aria-label="Distribución por estado">
      <g transform="rotate(-90 70 70)">
        {datos.map((d) => {
          const len = total ? (d.valor / total) * C : 0;
          const el = <circle key={d.etiqueta} cx="70" cy="70" r={R} fill="none" stroke={d.color} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acum}><title>{`${d.etiqueta}: ${d.valor}`}</title></circle>;
          acum += len;
          return el;
        })}
      </g>
      <text x="70" y="68" textAnchor="middle" fontSize="20" fontWeight="800" fill="#fff">{nf.format(total)}</text>
      <text x="70" y="84" textAnchor="middle" fontSize="9" fill="#9ca3af">Solicitudes</text>
    </svg>
  );
}

function Linea({ puntos }: { puntos: { fecha: string; solicitudes: number }[] }) {
  if (puntos.length < 2) return <Vacio texto="Aún no hay suficientes fechas." />;
  const W = 520, H = 130, p = 22;
  const max = Math.max(...puntos.map((x) => x.solicitudes));
  const xy = puntos.map((x, i) => [p + (i / (puntos.length - 1)) * (W - 2 * p), H - p - (x.solicitudes / max) * (H - 2 * p)] as const);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" role="img" aria-label="Solicitudes por fecha">
      <polyline fill="none" stroke="#f87171" strokeWidth="2" points={xy.map((q) => q.join(',')).join(' ')} />
      {xy.map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r="2.2" fill="#f87171"><title>{`${puntos[i].fecha}: ${puntos[i].solicitudes}`}</title></circle>)}
      <text x={p} y={H - 4} fontSize="9" fill="#94a3b8">{puntos[0].fecha}</text>
      <text x={W - p} y={H - 4} fontSize="9" fill="#94a3b8" textAnchor="end">{puntos[puntos.length - 1].fecha}</text>
      <text x={p} y={12} fontSize="9" fill="#94a3b8">máx. {max}/día</text>
    </svg>
  );
}

export function Dashboard() {
  const santa = useStore((s) => s.usuario?.rol) === 'SANTA';
  const [pais, setPais] = useState('');
  const [estado, setEstado] = useState('');
  const [modo, setModo] = useState<'3d' | '2d'>('3d');
  const [sel, setSel] = useState<string>();
  const d = useQuery(() => api.get<DashOp>('/dashboard/operacion', { pais, estado }), [pais, estado], { cada: 30_000 });
  const todos = useQuery(() => api.get<DashOp>('/dashboard/operacion'), []);
  const mapa = useQuery(() => api.get<{ ciudades: CiudadMapa[] }>('/mapa/resumen', { estado, pais }), [estado, pais], { cada: 60_000 });
  const prot = useQuery(() => api.get<Proteccion>('/dashboard/proteccion'), [], { cada: 5_000, activo: santa });
  const recientes = useQuery(() => api.get<Lista>('/solicitudes', { orden: 'fecha_solicitud:desc', pageSize: 6 }), [], { activo: !santa });

  if (d.error) return <ErrorBox error={d.error} reintentar={d.recargar} />;
  if (!d.data) return <Spinner />;
  const x = d.data;
  const enProceso = x.por_estado['En preparacion'] + x.por_estado['Listo para envio'] + x.por_estado.Enviado;
  const seleccionada = mapa.data?.ciudades.find((c) => `${c.pais}|${c.ciudad}` === sel);
  const maxPais = Math.max(1, ...(todos.data?.por_pais ?? x.por_pais).map((p) => p.solicitudes));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label><span className="label">País</span><select className="input !w-44" value={pais} onChange={(e) => (setSel(undefined), setPais(e.target.value))}><option value="">Todos</option>{(todos.data?.por_pais ?? []).map((p) => <option key={p.pais}>{p.pais}</option>)}</select></label>
        <label><span className="label">Estado de entrega</span><select className="input !w-48" value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos</option>{ESTADOS.map((e) => <option key={e} value={e}>{ETIQUETA[e]}</option>)}</select></label>
        <p className="ml-auto text-xs text-slate-400" aria-live="polite">Observado: {fechaHora(x.observado_en)} · las consultas no son una fotografía atómica</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi titulo="Solicitudes totales" valor={nf.format(x.total)} sub={estado || pais ? 'Con los filtros aplicados' : 'Todas las solicitudes'} color="border-t-red-500" icono="🎁" />
        <Kpi titulo="Unidades de regalos" valor={nf.format(x.unidades)} sub="Suma de cantidades (no de solicitudes)" color="border-t-emerald-500" icono="📦" />
        <Kpi titulo="En proceso" valor={nf.format(enProceso)} sub={`${x.por_estado['En preparacion']} prep. · ${x.por_estado['Listo para envio']} listas · ${x.por_estado.Enviado} enviadas`} color="border-t-sky-500" icono="🚚" />
        <Kpi titulo="Entregas completadas" valor={nf.format(x.por_estado.Entregado)} sub={`${String(x.entregado_pct).replace('.', ',')} % de las solicitudes`} color="border-t-violet-500" icono="✅" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card !p-0 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 p-4 pb-2">
            <h2 className="card-title !mb-0">◍ Mapa mundial de destinos</h2>
            <span className="ml-auto flex gap-1">
              <button className={`btn !min-h-0 !py-1 ${modo === '3d' ? 'btn-primary' : ''}`} onClick={() => setModo('3d')}>Globo 3D</button>
              <button className={`btn !min-h-0 !py-1 ${modo === '2d' ? 'btn-primary' : ''}`} onClick={() => setModo('2d')}>Mapa 2D</button>
            </span>
          </div>
          <div className="relative h-[420px]">
            <ul className="absolute left-3 top-2 z-10 space-y-1 rounded-xl border border-noche-600 bg-noche-900/85 p-2.5 text-xs">
              {ESTADOS.map((e) => <li key={e} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO[e] }} />{ETIQUETA[e]}</li>)}
            </ul>
            {(prot.data?.ataques ?? []).some((a) => a.estado !== 'RESUELTO') && (
              <div role="alert" className="absolute right-3 top-2 z-10 animate-pulse rounded-lg border border-red-500 bg-red-950/90 px-3 py-1.5 text-xs font-bold text-red-200">⚠ Ataque en curso: {(prot.data?.ataques ?? []).filter((a) => a.estado !== 'RESUELTO').length} ciudades afectadas</div>
            )}
            {mapa.data ? <Globe ciudades={mapa.data.ciudades} filtro={estado} seleccion={sel} onSelect={(c) => setSel(`${c.pais}|${c.ciudad}`)} modo={modo} alto={420} enfocar={pais} ataques={prot.data?.ataques ?? []} /> : <Spinner />}
            {seleccionada && (
              <div className="absolute bottom-3 right-3 max-w-[230px] rounded-xl border border-noche-600 bg-noche-900/90 p-3 text-xs">
                <p className="text-sm font-semibold">{seleccionada.ciudad}, {seleccionada.pais}</p>
                <p>{seleccionada.solicitudes} solicitudes · {seleccionada.unidades} unidades</p>
                <a className="mt-1 inline-block text-hielo-300 underline" href={`#/mapa`}>Ver en el mapa completo</a>
              </div>
            )}
            <p className="absolute bottom-1 left-3 text-[10px] text-slate-500">Puntos: centro urbano aproximado, no GPS. Líneas: rutas ilustrativas.</p>
          </div>
        </section>

        <div className="space-y-4">
          {santa ? (
            <section className="card" aria-label="Centro de seguridad">
              <h2 className="card-title">⛨ Centro de seguridad</h2>
              {!prot.data ? (prot.error ? <ErrorBox error={prot.error} /> : <Spinner />) : prot.data.incidentes.ultimo && prot.data.incidentes.ultimo.estado !== 'RESUELTO' ? (
                <a href="#/seguridad" className="block rounded-xl border border-red-600/50 bg-red-950/50 p-3 hover:bg-red-900/40">
                  <div className="flex items-center gap-2"><Badge color={prot.data.incidentes.ultimo.criticidad === 'ALTA' ? 'rojo' : 'naranja'}>{prot.data.incidentes.ultimo.criticidad}</Badge><span className="text-sm font-semibold">Incidente #{prot.data.incidentes.ultimo.numero} detectado</span></div>
                  <p className="mt-1 text-xs text-slate-300">{prot.data.incidentes.ultimo.motivo}</p>
                  <p className="mt-1 text-xs text-slate-400">{prot.data.incidentes.ultimo.afectados.length} registros · {hace(prot.data.incidentes.ultimo.creado_en)}</p>
                </a>
              ) : <p className="rounded-xl border border-emerald-600/40 bg-emerald-950/30 p-3 text-sm text-emerald-200">Sin incidentes abiertos.</p>}
              {prot.data && <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs"><div><dt className="text-slate-400">Detectados</dt><dd className="text-lg font-bold">{prot.data.incidentes.total}</dd></div><div><dt className="text-slate-400">Resueltos</dt><dd className="text-lg font-bold text-emerald-300">{prot.data.incidentes.resueltos}</dd></div><div><dt className="text-slate-400">Cambios</dt><dd className="text-lg font-bold">{nf.format(prot.data.cambios_registrados)}</dd></div></dl>}
            </section>
          ) : (
            <section className="card"><h2 className="card-title">⛨ Protección</h2><p className="text-sm text-slate-300">Los incidentes y la protección de evidencias son visibles solo para Santa. Tus cambios quedan registrados con tu identidad.</p></section>
          )}
          {santa && prot.data && (
            <section className="card" aria-label="Estado del escudo">
              <h2 className="card-title">Estado del escudo</h2>
              <ul className="space-y-2 text-sm">
                <li className="flex items-center justify-between"><span>Captura de cambios</span><Badge color={prot.data.captura.estado === 'OPERATIVA' ? 'verde' : prot.data.captura.estado === 'PROCESANDO' ? 'amarillo' : 'rojo'}>{prot.data.captura.estado}{prot.data.captura.pendientes ? ` · ${prot.data.captura.pendientes} pend.` : ''}</Badge></li>
                <li className="flex items-center justify-between"><span>Modo</span><Badge color={prot.data.modo === 'NORMAL' ? 'verde' : 'naranja'}>{prot.data.modo}</Badge></li>
                <li className="flex items-center justify-between"><span>Evidencias</span><Badge color={prot.data.proteccion_evidencias === 'S3_OBJECT_LOCK' ? 'verde' : 'amarillo'}>{prot.data.proteccion_evidencias === 'S3_OBJECT_LOCK' ? 'S3 Object Lock' : 'Simulación local'}</Badge></li>
                <li className="flex items-center justify-between"><span>Lote inicial</span><Badge color={prot.data.lote_validado ? 'verde' : 'naranja'}>{prot.data.lote_validado ? 'Validado' : 'Sin validar'}</Badge></li>
              </ul>
              <p className="mt-2 text-[11px] text-slate-500">Observado {hace(prot.data.observado_en)}. Un indicador no certifica la integridad de los datos.</p>
            </section>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <section className="card">
          <h2 className="card-title">Últimas actividades</h2>
          {santa ? (
            !prot.data ? <Spinner /> : prot.data.actividad.length === 0 ? <Vacio texto="Sin cambios registrados." /> : (
              <ul className="space-y-2 text-sm">
                {prot.data.actividad.slice(0, 6).map((a) => (
                  <li key={a.id + a.ts} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${a.autorizado ? 'bg-emerald-400' : 'bg-red-500'}`} /><span className="flex-1 truncate">{a.autorizado ? '' : '⚠ '}{a.tipo === 'INSERT' ? 'Alta' : a.tipo === 'REMOVE' ? 'Eliminación' : 'Modificación'} · {idCorto(a.id)}{a.autorizado ? '' : ' (escritura directa)'}</span><span className="shrink-0 text-xs text-slate-400">{hace(a.ts)}</span></li>
                ))}
              </ul>
            )
          ) : !recientes.data ? <Spinner /> : (
            <ul className="space-y-2 text-sm">{recientes.data.items.map((s) => <li key={s.id_solicitud} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO[s.payload.estado_entrega] }} /><span className="flex-1 truncate">{idCorto(s.id_solicitud)} · {s.payload.ciudad}</span><span className="text-xs text-slate-400">{s.payload.fecha_solicitud}</span></li>)}</ul>
          )}
        </section>
        <section className="card">
          <h2 className="card-title">Estado por país</h2>
          <ul className="space-y-2">
            {(todos.data?.por_pais ?? []).slice(0, 7).map((p) => (
              <li key={p.pais} className="text-xs"><div className="mb-0.5 flex justify-between"><span>{p.pais}</span><span className="tabular-nums text-slate-400">{p.solicitudes} · {p.unidades} u.</span></div><div className="h-2 rounded-full bg-noche-700"><div className="h-2 rounded-full bg-gradient-to-r from-sky-400 to-emerald-400" style={{ width: `${(100 * p.solicitudes) / maxPais}%` }} /></div></li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2 className="card-title">Distribución por estado</h2>
          <div className="flex items-center gap-4">
            <Donut total={Object.values(x.por_estado).reduce((a, b) => a + b, 0)} datos={ESTADOS.map((e) => ({ color: COLOR_ESTADO[e], valor: x.por_estado[e], etiqueta: ETIQUETA[e] }))} />
            <ul className="space-y-1 text-xs">{ESTADOS.map((e) => <li key={e} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO[e] }} />{ETIQUETA[e]} <b className="ml-auto tabular-nums">{nf.format(x.por_estado[e])}</b></li>)}</ul>
          </div>
        </section>
        <section className="card lg:col-span-2">
          <h2 className="card-title">Evolución de solicitudes (por fecha de solicitud)</h2>
          <Linea puntos={x.evolucion} />
        </section>
        {santa && (
          <section className="card">
            <h2 className="card-title">❄ Centro de recuperación</h2>
            <p className="text-sm text-slate-300">Revisa y aprueba planes de recuperación para mantener la integridad de los datos.</p>
            <p className="mt-2 text-xs text-slate-400">{prot.data ? `${prot.data.planes_pendientes} planes en borrador · ${prot.data.rescates_en_curso} en curso` : ''}</p>
            <a href="#/recuperacion" className="btn btn-primary mt-3">Ver planes pendientes →</a>
          </section>
        )}
      </div>
    </div>
  );
}
