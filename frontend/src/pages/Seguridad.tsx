import { useState } from 'react';
import { Badge, Campo, Confirmar, ErrorBox, Modal, Spinner, Vacio, critColor, errorTexto } from '../components/ui';
import { api } from '../lib/api';
import { config } from '../lib/config';
import { ESTADOS, ETIQUETA, fechaHora, hace, nf, nombreIncidente, persona } from '../lib/format';
import { useStore } from '../lib/store';
import { useQuery } from '../lib/useQuery';
import type { Incidente, Proteccion } from '../types';

interface Lote { cargado: boolean; validado: boolean; validado_por?: string; validado_en?: string; total?: number; unidades?: number; por_estado?: Record<string, number>; importado_en?: string; dataset?: { key: string }; hash_csv_bytes?: string; hash_contenido_tipado?: string }
interface Verif { regla: string; ok: boolean; detalle?: unknown }
interface Integridad { ts: string; referencia: string; resumen: { coinciden: number; difieren: number; ausentes: number; fuente_faltante: number }; items: { id: string; estado: string; motivo?: string; nota?: string }[] }

export function Seguridad() {
  const avisar = useStore((s) => s.avisar);
  const prot = useQuery(() => api.get<Proteccion>('/dashboard/proteccion'), [], { cada: 10_000 });
  const inc = useQuery(() => api.get<Incidente[]>('/incidentes'), [], { cada: 10_000 });
  const lote = useQuery(() => api.get<Lote>('/lote/resumen'), []);
  const modo = useQuery(() => api.get<{ modo: string; revision: number; motivo: string; actor: string | null; ts: string | null }>('/modo'), []);
  const [verif, setVerif] = useState<Verif[]>();
  const [cambiarModo, setCambiarModo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [manual, setManual] = useState(false);
  const [integ, setInteg] = useState<Integridad>();
  const [ids, setIds] = useState('');
  const [ref, setRef] = useState<'CHECKPOINT' | 'HISTORIAL_PREVIO'>('CHECKPOINT');
  const [ocupado, setOcupado] = useState(false);
  const [sab, setSab] = useState<string>();

  const cambiarAuto = async (cambio: { contener?: boolean; recuperar?: boolean; umbral?: number; ventana?: number }) => {
    try {
      await api.put('/autoproteccion', { ...cambio, revision_esperada: prot.data?.autoproteccion.revision });
      avisar('ok', 'Autoprotección actualizada.');
      prot.recargar();
    } catch (e) {
      avisar('error', errorTexto(e));
    }
  };
  const recargar = () => void Promise.all([prot.recargar(), inc.recargar(), lote.recargar(), modo.recargar()]);

  const validar = async () => {
    setOcupado(true);
    try {
      const r = await api.post<{ verificaciones: Verif[]; ya_validado: boolean }>('/lote/validar');
      setVerif(r.verificaciones);
      avisar('ok', r.ya_validado ? 'El lote ya estaba validado.' : 'Lote inicial validado.');
    } catch (e: any) {
      if (Array.isArray(e?.detalle)) setVerif(e.detalle);
      avisar('error', errorTexto(e));
    } finally {
      setOcupado(false);
      recargar();
    }
  };

  const idsLista = ids.split(/[\s,;]+/).filter(Boolean);
  const comprobar = async () => {
    setOcupado(true);
    try {
      setInteg(await api.post<Integridad>('/integridad/comprobar', { referencia: ref, ids: idsLista }));
    } catch (e) {
      avisar('error', errorTexto(e));
    } finally {
      setOcupado(false);
    }
  };

  if (prot.error) return <ErrorBox error={prot.error} reintentar={prot.recargar} />;
  if (!prot.data || !modo.data) return <Spinner />;
  const p = prot.data;
  const m = modo.data;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <section className="card">
          <h2 className="card-title">Modo de la aplicación</h2>
          <Badge color={m.modo === 'NORMAL' ? 'verde' : 'naranja'}>{m.modo}</Badge>
          <p className="mt-2 text-xs text-slate-400">{m.modo === 'SEGURO' ? 'Las escrituras de la app están bloqueadas (423). Úsalo durante un incidente o un rescate.' : 'La app acepta cambios autorizados.'}</p>
          <p className="mt-1 text-xs text-slate-500">Último cambio: {m.actor ? persona(m.actor) : 'inicial'} · {fechaHora(m.ts)} · {m.motivo}</p>
          <button className="btn mt-3" onClick={() => setCambiarModo(true)}>{m.modo === 'NORMAL' ? 'Activar modo seguro' : 'Volver a modo normal'}</button>
        </section>
        <section className="card">
          <h2 className="card-title">Autoprotección del escudo</h2>
          <p className="mb-2 text-xs text-slate-400">Tú decides cuánto actúa el escudo por su cuenta. Puedes cambiarlo cuando quieras.</p>
          <ul className="space-y-3 text-sm">
            <li className="flex items-start justify-between gap-3">
              <span>Contención automática<span className="block text-xs text-slate-400">Un incidente ALTA activa solo el modo seguro.</span></span>
              <button role="switch" aria-checked={p.autoproteccion.contener} aria-label="Contención automática" className={`btn !min-h-0 !py-1 ${p.autoproteccion.contener ? 'btn-primary' : ''}`} onClick={() => void cambiarAuto({ contener: !p.autoproteccion.contener })}>{p.autoproteccion.contener ? 'ACTIVADA' : 'Desactivada'}</button>
            </li>
            <li className="flex items-start justify-between gap-3">
              <span>Recuperación automática<span className="block text-xs text-slate-400">Si se elimina una o varias filas sin autorización, el escudo las recrea desde la bóveda sin esperar tu aprobación.</span></span>
              <button role="switch" aria-checked={p.autoproteccion.recuperar} aria-label="Recuperación automática" className={`btn !min-h-0 !py-1 ${p.autoproteccion.recuperar ? 'btn-primary' : ''}`} onClick={() => void cambiarAuto({ recuperar: !p.autoproteccion.recuperar })}>{p.autoproteccion.recuperar ? 'ACTIVADA' : 'Desactivada'}</button>
            </li>
          </ul>
          <form className="mt-3 flex flex-wrap items-end gap-2 text-xs" onSubmit={(ev) => { ev.preventDefault(); const f = new FormData(ev.currentTarget); void cambiarAuto({ umbral: Number(f.get('umbral')), ventana: Number(f.get('ventana')) }); }}>
            <label>Eliminaciones para ALTA<input name="umbral" type="number" min={1} max={100} defaultValue={p.autoproteccion.umbral ?? 3} key={`u${p.autoproteccion.revision}`} className="input !w-20" /></label>
            <label>Ventana (s)<input name="ventana" type="number" min={5} max={600} defaultValue={p.autoproteccion.ventana ?? 30} key={`v${p.autoproteccion.revision}`} className="input !w-20" /></label>
            <button className="btn !min-h-0 !py-1" type="submit">Guardar</button>
          </form>
          {p.autoproteccion.ts && <p className="mt-2 text-xs text-slate-500">Último cambio: {persona(p.autoproteccion.actor)} · {fechaHora(p.autoproteccion.ts)}</p>}
        </section>
        <section className="card">
          <h2 className="card-title">Estado del escudo</h2>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between"><span>Captura de cambios</span><Badge color={p.captura.estado === 'OPERATIVA' ? 'verde' : p.captura.estado === 'PROCESANDO' ? 'amarillo' : 'rojo'}>{p.captura.estado}</Badge></li>
            <li className="flex justify-between"><span>Eventos capturados</span><b>{nf.format(p.captura.eventos)}</b></li>
            <li className="flex justify-between"><span>Pendientes / retrasados</span><b>{p.captura.pendientes} / {p.captura.atrasados}</b></li>
            <li className="flex justify-between"><span>Protección de evidencias</span><Badge color={p.proteccion_evidencias === 'S3_OBJECT_LOCK' ? 'verde' : 'amarillo'}>{p.proteccion_evidencias === 'S3_OBJECT_LOCK' ? 'S3 Object Lock' : 'Simulación local'}</Badge></li>
          </ul>
          {p.proteccion_evidencias === 'LOCAL_SIMULADA' && <p className="mt-2 text-xs text-orange-300">El almacenamiento local no equivale a S3 Object Lock; es solo una simulación para desarrollo.</p>}
        </section>
        <section className="card">
          <h2 className="card-title">Lote inicial</h2>
          {!lote.data ? <Spinner /> : !lote.data.cargado ? <p className="text-sm text-slate-400">Aún no se ha ejecutado la carga inicial del CSV.</p> : (
            <>
              <p className="text-sm">{nf.format(lote.data.total ?? 0)} solicitudes · {nf.format(lote.data.unidades ?? 0)} unidades</p>
              <p className="mt-1 text-xs text-slate-400">{lote.data.dataset?.key ?? 'dataset'} · importado {fechaHora(lote.data.importado_en)}</p>
              <p className="mt-2"><Badge color={lote.data.validado ? 'verde' : 'naranja'}>{lote.data.validado ? `Validado por ${persona(lote.data.validado_por)}` : 'Pendiente de validación'}</Badge></p>
              {!lote.data.validado && <button className="btn btn-primary mt-3" disabled={ocupado} onClick={validar}>{ocupado ? 'Validando…' : 'Validar lote inicial'}</button>}
            </>
          )}
        </section>
      </div>

      {verif && (
        <section className="card" aria-live="polite">
          <h2 className="card-title">Resultado de la validación del lote</h2>
          <ul className="space-y-1 text-sm">{verif.map((v) => <li key={v.regla} className="flex gap-2"><span className={v.ok ? 'text-emerald-400' : 'text-red-400'}>{v.ok ? '✔' : '✘'}</span>{v.regla}</li>)}</ul>
        </section>
      )}

      <section className="card !p-0 overflow-hidden">
        <div className="flex items-center gap-2 p-4 pb-2"><h2 className="card-title !mb-0">Incidentes</h2><button className="btn ml-auto !min-h-0 !py-1" onClick={() => setManual(true)}>Reportar incidente manual</button></div>
        {inc.error ? <div className="p-4"><ErrorBox error={inc.error} /></div> : !inc.data ? <Spinner /> : inc.data.length === 0 ? <Vacio texto="Sin incidentes detectados." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]"><thead className="border-b border-noche-700"><tr><th className="th">Criticidad</th><th className="th">Incidente</th><th className="th">Registros</th><th className="th">Detectado</th><th className="th">Estado</th><th className="th" /></tr></thead>
              <tbody>{inc.data.map((i) => (
                <tr key={i.id} className="border-b border-noche-700/50">
                  <td className="td"><Badge color={critColor(i.criticidad)}>{i.criticidad}</Badge></td>
                  <td className="td max-w-xs"><p className="font-semibold">{nombreIncidente(i)}</p><p className="truncate text-xs text-slate-300" title={i.motivo}>{i.motivo}</p><p className="truncate font-mono text-[10px] text-slate-600" title={i.id}>{i.id}</p></td>
                  <td className="td">{i.afectados.length}</td>
                  <td className="td whitespace-nowrap text-xs">{hace(i.creado_en)}</td>
                  <td className="td"><Badge color={i.estado === 'RESUELTO' ? 'verde' : i.estado === 'EN_RESCATE' ? 'amarillo' : 'rojo'}>{i.estado.replace('_', ' ')}</Badge></td>
                  <td className="td"><a className="btn !min-h-0 !py-1" href={`#/recuperacion?incidente=${encodeURIComponent(i.id)}`}>Preparar recuperación</a></td>
                </tr>))}</tbody></table>
          </div>
        )}
        <p className="p-3 text-xs text-slate-500">Cobertura de la detección: {inc.data?.[0]?.cobertura ?? `eliminaciones masivas (≥3 en ventana fija), modificaciones y altas directas fuera de la app. No reconoce todos los ataques; usa el reporte manual si sospechas de otros.`}</p>
      </section>

      <section className="card">
        <h2 className="card-title">Comprobar integridad</h2>
        <p className="mb-3 text-sm text-slate-400">Compara registros contra una referencia. Solo informa: no restaura nada. Una diferencia puede ser un cambio legítimo posterior.</p>
        <div className="grid gap-3 md:grid-cols-[1fr_220px_auto]">
          <Campo etiqueta="IDs (separados por coma, espacio o salto de línea)"><textarea className="input min-h-[60px]" value={ids} onChange={(e) => setIds(e.target.value)} placeholder="NAV-0001, NAV-0002" /></Campo>
          <Campo etiqueta="Referencia"><select className="input" value={ref} onChange={(e) => setRef(e.target.value as typeof ref)}><option value="CHECKPOINT">Lote inicial validado</option><option value="HISTORIAL_PREVIO">Versión previa (historial)</option></select></Campo>
          <button className="btn btn-primary self-end" disabled={!idsLista.length || ocupado} onClick={comprobar}>Comprobar</button>
        </div>
        {integ && (
          <div className="mt-3 text-sm" aria-live="polite">
            <p>{integ.resumen.coinciden} coinciden · {integ.resumen.difieren} difieren · {integ.resumen.ausentes} ausentes · {integ.resumen.fuente_faltante} sin fuente <span className="text-xs text-slate-500">({fechaHora(integ.ts)})</span></p>
            <ul className="mt-2 max-h-40 space-y-0.5 overflow-auto text-xs">{integ.items.map((i) => <li key={i.id}><span className="font-mono">{i.id}</span> — {i.estado}{i.nota ? ` · ${i.nota}` : ''}</li>)}</ul>
          </div>
        )}
      </section>

      {config.auth === 'local' && (
        <section className="card border-dashed border-orange-500/50">
          <h2 className="card-title">🧪 Simulador de sabotaje (solo desarrollo local)</h2>
          <p className="mb-3 text-sm text-slate-400">Borra registros directamente en la base local, sin pasar por la app, para demostrar la detección. No existe en AWS.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-peligro" onClick={async () => { try { const l = await api.get<{ items: { id_solicitud: string }[] }>('/solicitudes', { orden: 'id_solicitud:desc', pageSize: 3 }); const r = await api.post('/dev/sabotaje', { accion: 'eliminar', ids: l.items.map((x) => x.id_solicitud) }); setSab(JSON.stringify(r, null, 1)); recargar(); } catch (e) { setSab(errorTexto(e)); } }}>Eliminar 3 registros directamente</button>
          </div>
          {sab && <pre className="mt-2 max-h-32 overflow-auto rounded bg-noche-900 p-2 text-xs">{sab}</pre>}
        </section>
      )}

      {cambiarModo && (
        <Confirmar titulo={m.modo === 'NORMAL' ? 'Activar modo seguro' : 'Volver a modo normal'} ok="Confirmar" peligro={m.modo === 'NORMAL'} onCancel={() => setCambiarModo(false)}
          texto={m.modo === 'NORMAL' ? 'Se bloquearán las escrituras de la app hasta que vuelvas a modo normal.' : 'La app volverá a aceptar cambios autorizados. Exige el lote inicial validado.'}
          onOk={async () => { try { await api.put('/modo', { modo: m.modo === 'NORMAL' ? 'SEGURO' : 'NORMAL', motivo, revision_esperada: m.revision }); avisar('ok', 'Modo actualizado.'); setCambiarModo(false); setMotivo(''); recargar(); } catch (e) { avisar('error', errorTexto(e)); } }}>
          <Campo etiqueta="Motivo (obligatorio)"><input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
        </Confirmar>
      )}
      {manual && <IncidenteManual onClose={() => setManual(false)} onCreado={() => { setManual(false); recargar(); }} />}
      <p className="text-xs text-slate-500">Observado {hace(p.observado_en)} · {ESTADOS.length} estados de entrega vigilados · {ETIQUETA.Entregado} es estado final.</p>
    </div>
  );
}

function IncidenteManual({ onClose, onCreado }: { onClose: () => void; onCreado: () => void }) {
  const avisar = useStore((s) => s.avisar);
  const [ids, setIds] = useState('');
  const [motivo, setMotivo] = useState('');
  const [crit, setCrit] = useState('MEDIA');
  return (
    <Modal titulo="Reportar incidente manual" onClose={onClose}>
      <div className="space-y-3">
        <Campo etiqueta="IDs afectados"><textarea className="input min-h-[70px]" value={ids} onChange={(e) => setIds(e.target.value)} /></Campo>
        <Campo etiqueta="Criticidad"><select className="input" value={crit} onChange={(e) => setCrit(e.target.value)}><option>BAJA</option><option>MEDIA</option><option>ALTA</option></select></Campo>
        <Campo etiqueta="Motivo"><input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
        <div className="flex justify-end gap-2"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={async () => { try { await api.post('/incidentes', { ids: ids.split(/[\s,;]+/).filter(Boolean), criticidad: crit, motivo }); avisar('ok', 'Incidente registrado.'); onCreado(); } catch (e) { avisar('error', errorTexto(e)); } }}>Registrar</button></div>
      </div>
    </Modal>
  );
}
