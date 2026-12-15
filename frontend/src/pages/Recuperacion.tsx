import { useState } from 'react';
import { Badge, Campo, Confirmar, ErrorBox, Spinner, Vacio, errorTexto } from '../components/ui';
import { api } from '../lib/api';
import { fechaHora, idCorto, nombreIncidente, persona } from '../lib/format';
import { useStore } from '../lib/store';
import { useQuery } from '../lib/useQuery';
import type { Incidente } from '../types';

interface Resumen { id: string; incidenteId: string | null; revision: number; estado: string; creado_por: string; creado_en: string }
interface Accion { id: string; accion: string; motivo: string; objetivo: any; observado: any }
interface Plan {
  id: string; incidenteId: string | null; estado: string; revision: number; referencia: { tipo: string }; huella: string; creado_por: string; creado_en: string;
  acciones: Accion[]; aprobacion: { aprobado_por: string; ts: string; huella: string } | null;
  recibos: { id: string; resultado: string; motivo?: string; ts: string }[];
  verificacion: { id: string; resultado: string; diferencias?: unknown }[];
  ejecucion: { estado?: string } | null; reporte: { estado: string } | null; revisiones: { revision: number; huella: string }[];
}

const ACC: Record<string, { t: string; c: 'verde' | 'azul' | 'naranja' | 'gris' | 'rojo' }> = {
  RESTAURAR: { t: 'Restaurar', c: 'azul' }, RECREAR: { t: 'Recrear', c: 'verde' }, CONFLICTO: { t: 'Conflicto: no se sobrescribe', c: 'naranja' }, SIN_CAMBIOS: { t: 'Sin cambios', c: 'gris' }, SIN_FUENTE: { t: 'Sin fuente', c: 'rojo' },
};
const ESTADO_PLAN: Record<string, string> = { BORRADOR: 'Borrador', EN_EJECUCION: 'En ejecución', EXITO: 'Completado', FALLO: 'Fallido', PARCIAL: 'Parcial' };

function Cmp({ a }: { a: Accion }) {
  const campos = ['nombre', 'apellido', 'edad', 'pais', 'ciudad', 'regalo', 'cantidad', 'estado_entrega'];
  const o = a.objetivo?.payload, c = a.observado?.payload;
  return (
    <div className="grid grid-cols-2 gap-2 text-xs">
      <div><p className="mb-1 font-semibold text-slate-300">Ahora</p>{c ? <ul>{campos.map((k) => <li key={k} className={o && o[k] !== c[k] ? 'text-orange-300' : ''}>{k}: {String(c[k])}</li>)}</ul> : <p className="text-red-300">No existe</p>}</div>
      <div><p className="mb-1 font-semibold text-slate-300">Después (referencia)</p>{o ? <ul>{campos.map((k) => <li key={k} className={c && o[k] !== c[k] ? 'text-emerald-300' : ''}>{k}: {String(o[k])}</li>)}</ul> : <p className="text-red-300">Sin fuente</p>}</div>
    </div>
  );
}

export function Recuperacion() {
  const avisar = useStore((s) => s.avisar);
  const inicial = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('incidente') ?? '';
  const planes = useQuery(() => api.get<Resumen[]>('/planes'), [], { cada: 5000 });
  const inc = useQuery(() => api.get<Incidente[]>('/incidentes'), []);
  const [sel, setSel] = useState<string>();
  const [nuevo, setNuevo] = useState(!!inicial);
  const [incId, setIncId] = useState(inicial);
  const [ref, setRef] = useState('HISTORIAL_PREVIO');
  const [ocupado, setOcupado] = useState(false);
  const [aprobar, setAprobar] = useState(false);
  const plan = useQuery(() => api.get<Plan>(`/planes/${sel}`), [sel], { activo: !!sel, cada: 2000 });

  const crear = async () => {
    setOcupado(true);
    try {
      const p = await api.post<Plan>('/planes', { incidenteId: incId, referencia: ref });
      setSel(p.id);
      setNuevo(false);
      avisar('ok', `Plan ${p.id} preparado. Revisa la comparación antes de aprobar: no se ha modificado ningún dato.`);
      void planes.recargar();
    } catch (e) {
      avisar('error', errorTexto(e));
    } finally {
      setOcupado(false);
    }
  };
  const p = plan.data;
  const ejecutables = p?.acciones.filter((a) => a.accion === 'RESTAURAR' || a.accion === 'RECREAR').length ?? 0;

  const descargar = async () => {
    try {
      const r = await api.get<unknown>(`/planes/${sel}/reporte`);
      if (!r) return avisar('info', 'El reporte aún no está disponible.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }));
      a.download = `reporte-${sel}.json`;
      a.click();
    } catch (e) {
      avisar('error', errorTexto(e));
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
      <section className="card h-fit">
        <div className="mb-2 flex items-center"><h2 className="card-title !mb-0">Planes de recuperación</h2><button className="btn btn-primary ml-auto !min-h-0 !py-1" onClick={() => setNuevo(true)}>+ Nuevo plan</button></div>
        <p className="mb-3 text-xs text-slate-400">Un plan se prepara sin tocar los datos. Solo Santa aprueba una revisión exacta; la recuperación nunca se inicia sola.</p>
        {planes.error ? <ErrorBox error={planes.error} /> : !planes.data ? <Spinner /> : planes.data.length === 0 ? <Vacio texto="Aún no hay planes." /> : (
          <ul className="space-y-1.5">{planes.data.map((x) => <li key={x.id}><button className={`w-full rounded-lg border p-2.5 text-left text-sm ${sel === x.id ? 'border-navidad-500 bg-navidad-500/10' : 'border-noche-600 hover:bg-noche-700/50'}`} onClick={() => setSel(x.id)}><div className="flex items-center justify-between"><span className="font-mono text-xs">{x.id}</span><Badge color={x.estado === 'EXITO' ? 'verde' : x.estado === 'EN_EJECUCION' ? 'amarillo' : x.estado === 'FALLO' ? 'rojo' : 'gris'}>{ESTADO_PLAN[x.estado] ?? x.estado}</Badge></div><p className="mt-1 text-xs text-slate-400">rev. {x.revision} · {fechaHora(x.creado_en)}</p></button></li>)}</ul>
        )}
      </section>

      <section className="space-y-4">
        {!sel ? <div className="card"><Vacio texto="Selecciona un plan o prepara uno nuevo desde un incidente." /></div> : plan.error ? <ErrorBox error={plan.error} reintentar={plan.recargar} /> : !p ? <Spinner /> : (
          <>
            <div className="card">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{p.id}</h2><Badge color={p.estado === 'EXITO' ? 'verde' : p.estado === 'EN_EJECUCION' ? 'amarillo' : p.estado === 'FALLO' ? 'rojo' : 'gris'}>{ESTADO_PLAN[p.estado] ?? p.estado}</Badge>
                <Badge color="azul">Revisión {p.revision}</Badge><Badge color="gris">Ref.: {p.referencia.tipo === 'CHECKPOINT' ? 'Lote validado' : 'Versión previa'}</Badge>
              </div>
              <p className="mt-1 break-all text-xs text-slate-400">Huella de la revisión: <span className="font-mono">{p.huella}</span></p>
              {p.incidenteId && <p className="text-xs text-slate-400">{(() => { const i = inc.data?.find((x) => x.id === p.incidenteId); return i ? `${nombreIncidente(i)} · ${i.criticidad}` : `Incidente ${p.incidenteId}`; })()}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn" disabled={p.estado === 'EN_EJECUCION'} onClick={async () => { try { await api.post(`/planes/${p.id}/revisiones`, {}); avisar('info', 'Se recalculó el plan: es una nueva revisión y requiere nueva aprobación.'); void plan.recargar(); } catch (e) { avisar('error', errorTexto(e)); } }}>Recalcular (nueva revisión)</button>
                <button className="btn btn-ok" disabled={p.estado === 'EN_EJECUCION' || p.estado === 'EXITO' || ejecutables === 0 || !!p.aprobacion} onClick={() => setAprobar(true)}>Aprobar revisión {p.revision} y recuperar</button>
                {p.reporte?.estado === 'DISPONIBLE' && <button className="btn" onClick={descargar}>Descargar reporte</button>}
              </div>
              {p.aprobacion && <p className="mt-2 text-xs text-emerald-300">Aprobada por {persona(p.aprobacion.aprobado_por)} · {fechaHora(p.aprobacion.ts)}</p>}
              {ejecutables === 0 && !p.aprobacion && <p className="mt-2 text-xs text-orange-300">Este plan no tiene registros que restaurar o recrear.</p>}
              {p.estado === 'EN_EJECUCION' && <p className="mt-2 text-xs text-yellow-300" aria-live="polite">Rescate en curso: {p.recibos.length}/{ejecutables} registros procesados. Actualizando cada 2 s…</p>}
            </div>

            <div className="card !p-0 overflow-hidden">
              <h3 className="card-title p-4 pb-0">Comparación antes / después ({p.acciones.length} registros)</h3>
              <div className="max-h-[480px] divide-y divide-noche-700 overflow-auto">
                {p.acciones.map((a) => {
                  const rec = p.recibos.find((r) => r.id === a.id);
                  const ver = p.verificacion.find((r) => r.id === a.id);
                  return (
                    <details key={a.id} className="group p-3">
                      <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm"><span className="w-28 font-mono text-xs" title={a.id}>{idCorto(a.id)}</span><Badge color={ACC[a.accion]?.c ?? 'gris'}>{ACC[a.accion]?.t ?? a.accion}</Badge>{rec && <Badge color={['RESTAURADA', 'RECREADA', 'SIN_CAMBIOS'].includes(rec.resultado) ? 'verde' : 'naranja'}>{rec.resultado}</Badge>}{ver && <Badge color={ver.resultado === 'VERIFICADA' ? 'verde' : ver.resultado === 'DIFIERE' ? 'rojo' : 'naranja'}>verif. {ver.resultado}</Badge>}<span className="truncate text-xs text-slate-400">{a.motivo}</span></summary>
                      <div className="mt-3"><Cmp a={a} /></div>
                    </details>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      {nuevo && (
        <Confirmar titulo="Preparar plan de recuperación" ok={ocupado ? 'Preparando…' : 'Preparar plan'} onCancel={() => setNuevo(false)} onOk={crear} texto="Se calcula la comparación contra la referencia elegida. No se modifica ningún dato.">
          <Campo etiqueta="Incidente">
            <select className="input" value={incId} onChange={(e) => setIncId(e.target.value)}><option value="">— selecciona —</option>{inc.data?.map((i) => <option key={i.id} value={i.id}>{nombreIncidente(i)} · {i.criticidad} · {i.afectados.length} registros</option>)}</select>
          </Campo>
          <Campo etiqueta="Referencia de recuperación">
            <select className="input" value={ref} onChange={(e) => setRef(e.target.value)}><option value="HISTORIAL_PREVIO">Versión previa al incidente (historial protegido)</option><option value="CHECKPOINT">Lote inicial validado (checkpoint)</option></select>
          </Campo>
        </Confirmar>
      )}
      {aprobar && p && (
        <Confirmar titulo="Aprobar recuperación" ok="Aprobar e iniciar" onCancel={() => setAprobar(false)}
          texto={<>Apruebas <b>exactamente</b> la revisión {p.revision} (huella <span className="font-mono text-xs">{p.huella.slice(0, 12)}…</span>): {ejecutables} registro(s) se restaurarán o recrearán; los conflictos no se sobrescriben. Después se verifica y se genera un reporte.</>}
          onOk={async () => { try { await api.post(`/planes/${p.id}/aprobar`, { revision: p.revision, huella: p.huella }); avisar('ok', 'Rescate iniciado.'); setAprobar(false); void plan.recargar(); void planes.recargar(); } catch (e) { avisar('error', errorTexto(e)); setAprobar(false); } }} />
      )}
    </div>
  );
}
