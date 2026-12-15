import { useState } from 'react';
import { MapaSelector } from '../components/MapaSelector';
import { Badge, Campo, Confirmar, ErrorBox, GESTION_TXT, Modal, Spinner, Vacio, errorTexto, gestionColor } from '../components/ui';
import { api } from '../lib/api';
import { COLOR_ESTADO, ESTADOS, ETIQUETA, campos, fechaHora, idCorto, nf, persona, type Estado } from '../lib/format';
import { useStore } from '../lib/store';
import { useQuery } from '../lib/useQuery';
import type { Lista, Payload, Solicitud } from '../types';

const SIG: Record<Estado, Estado | null> = { Pendiente: 'En preparacion', 'En preparacion': 'Listo para envio', 'Listo para envio': 'Enviado', Enviado: 'Entregado', Entregado: null };

interface Detalle {
  solicitud: Solicitud;
  gestion_efectiva: string;
  historial: { id: string; tipo: string; ts: string; autorizado: boolean; operacion_id: string; actor: string; cambios: Record<string, unknown> }[];
}

function EstadoBadge({ e }: { e: Estado }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO[e] }} />
      {ETIQUETA[e]}
    </span>
  );
}

const VACIO: Omit<Payload, 'fecha_solicitud' | 'estado_entrega'> = { nombre: '', apellido: '', edad: 8, pais: '', ciudad: '', regalo: '', cantidad: 1 };

type Ubicacion = { lat: number; lon: number };
export function FormSolicitud({ inicial, titulo, onClose, onGuardar }: { inicial?: Solicitud; titulo: string; onClose: () => void; onGuardar: (v: typeof VACIO & { ubicacion?: Ubicacion }) => Promise<void> }) {
  const [ubicacion, setUbicacion] = useState<Ubicacion>();
  const [v, setV] = useState({ ...VACIO, ...(inicial ? inicial.payload : {}) });
  const [err, setErr] = useState<string>();
  const [ocupado, setOcupado] = useState(false);
  const ub = useQuery(() => api.get<{ pais: string; centro: Ubicacion | null; ciudades: { ciudad: string; precision: 'ciudad' | 'pais' | null }[] }[]>('/ubicaciones'), []);
  const t = (k: keyof typeof VACIO, lista?: string) => <input className="input" list={lista} value={String(v[k])} onChange={(e) => { if (k === 'pais' || k === 'ciudad') setUbicacion(undefined); setV({ ...v, [k]: e.target.value }); }} />;
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const paisSel = ub.data?.find((p) => norm(p.pais) === norm(String(v.pais)));
  const ciudadConocida = !!paisSel?.ciudades.some((c) => c.precision === 'ciudad' && norm(c.ciudad) === norm(String(v.ciudad)));
  const paisConUbicacion = !!paisSel?.centro;
  const necesitaMarcar = !!String(v.pais).trim() && !!String(v.ciudad).trim() && !!ub.data && !ciudadConocida;
  const avisoMapa = ubicacion && necesitaMarcar ? `📍 Ubicación marcada (${ubicacion.lat.toFixed(2)}, ${ubicacion.lon.toFixed(2)}): ${v.ciudad} aparecerá en ese punto del mapa.` : !String(v.pais).trim() || !String(v.ciudad).trim() || !ub.data ? null : ciudadConocida ? `📍 Aparecerá en el mapa en ${v.ciudad}.` : paisSel && paisConUbicacion ? `📍 Ciudad nueva: haz clic en el mapa para marcarla. Si no la marcas, aparecerá en el centro de ${paisSel.pais}.` : '⚠ País nuevo: haz clic en el mapa para marcar dónde está la ciudad (obligatorio).';
  const n = (k: 'edad' | 'cantidad', max: number) => <input className="input" type="number" min={k === 'edad' ? 0 : 1} max={max} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} />;
  return (
    <Modal titulo={titulo} onClose={onClose}>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (necesitaMarcar && !paisConUbicacion && !ubicacion) return setErr('Marca en el mapa dónde está la ciudad: el país no está en el catálogo.');
          setOcupado(true);
          setErr(undefined);
          try {
            await onGuardar({ nombre: v.nombre, apellido: v.apellido, edad: Number(v.edad), pais: v.pais, ciudad: v.ciudad, regalo: v.regalo, cantidad: Number(v.cantidad), ...(necesitaMarcar && ubicacion ? { ubicacion } : {}) });
          } catch (x) {
            setErr(errorTexto(x));
          } finally {
            setOcupado(false);
          }
        }}
      >
        <Campo etiqueta="Nombre">{t('nombre')}</Campo>
        <Campo etiqueta="Apellido">{t('apellido')}</Campo>
        <Campo etiqueta="Edad">{n('edad', 120)}</Campo>
        <Campo etiqueta="Cantidad de regalos">{n('cantidad', 1000)}</Campo>
        <Campo etiqueta="País">{t('pais', 'np-paises')}</Campo>
        <Campo etiqueta="Ciudad">{t('ciudad', 'np-ciudades')}</Campo>
        <datalist id="np-paises">{ub.data?.map((p) => <option key={p.pais} value={p.pais} />)}</datalist>
        <datalist id="np-ciudades">{paisSel?.ciudades.map((c) => <option key={c.ciudad} value={c.ciudad} />)}</datalist>
        {avisoMapa && <p className={`text-xs sm:col-span-2 ${necesitaMarcar && !paisConUbicacion && !ubicacion ? 'text-orange-300' : 'text-slate-400'}`}>{avisoMapa}</p>}
        {necesitaMarcar && <div className="sm:col-span-2"><MapaSelector centro={paisSel?.centro ?? null} valor={ubicacion} onChange={setUbicacion} /></div>}
        <div className="sm:col-span-2"><Campo etiqueta="Regalo">{t('regalo')}</Campo></div>
        {err && <p role="alert" className="rounded-lg border border-red-700/60 bg-red-950/40 p-2 text-sm text-red-200 sm:col-span-2">{err}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  );
}

export function SolicitudDetalle({ id, onClose, onCambio }: { id: string; onClose: () => void; onCambio: () => void }) {
  const rol = useStore((s) => s.usuario!.rol);
  const avisar = useStore((s) => s.avisar);
  const d = useQuery(() => api.get<Detalle>(`/solicitudes/${encodeURIComponent(id)}`), [id]);
  const [accion, setAccion] = useState<'editar' | 'rechazar' | 'eliminar' | 'avanzar' | null>(null);
  const [motivo, setMotivo] = useState('');
  const santa = rol === 'SANTA';
  const sup = santa || rol === 'ELFO_SUPERVISOR';

  const ejecutar = async (f: () => Promise<unknown>, ok: string) => {
    try {
      await f();
      avisar('ok', ok);
      setAccion(null);
      setMotivo('');
      await d.recargar();
      onCambio();
    } catch (e) {
      avisar('error', errorTexto(e));
    }
  };

  const s = d.data?.solicitud;
  const g = d.data?.gestion_efectiva;
  const e = s?.payload.estado_entrega;
  const sig = e ? SIG[e] : null;
  return (
    <Modal titulo={`Solicitud ${idCorto(id)}`} onClose={onClose} ancho="max-w-3xl">
      {d.error ? <ErrorBox error={d.error} reintentar={d.recargar} /> : !s || !g || !e ? <Spinner /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <EstadoBadge e={e} />
            <Badge color={gestionColor(g)}>{GESTION_TXT[g] ?? g}</Badge>
            <Badge color="gris">v{s.version}</Badge>
            <Badge color="gris">origen {s.origen}</Badge>
          </div>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {([['Nombre', `${s.payload.nombre} ${s.payload.apellido}`], ['Edad', s.payload.edad], ['País', s.payload.pais], ['Ciudad', s.payload.ciudad], ['Regalo', s.payload.regalo], ['Cantidad', s.payload.cantidad], ['Fecha de solicitud', s.payload.fecha_solicitud], ['ID completo', s.id_solicitud], ['Actualizado por', persona(s.actualizado_por)], ['Actualizado', fechaHora(s.actualizado_en)], ['Operación', s.operacion_id]] as const).map(([k, val]) => (
              <div key={k}><dt className="text-xs text-slate-400">{k}</dt><dd className="break-all">{val}</dd></div>
            ))}
          </dl>

          <div className="flex flex-wrap gap-2 border-t border-noche-700 pt-3">
            {santa && g !== 'APROBADA' && g !== 'RECHAZADA' && g !== 'NO_REGISTRADA' && <button className="btn btn-ok" onClick={() => ejecutar(() => api.post(`/solicitudes/${id}/decision`, { decision: 'APROBADA', version_esperada: s.version }), 'Solicitud aprobada.')}>Aprobar</button>}
            {santa && g !== 'APROBADA' && g !== 'RECHAZADA' && g !== 'NO_REGISTRADA' && <button className="btn btn-peligro" onClick={() => setAccion('rechazar')}>Rechazar</button>}
            {santa && (g === 'APROBADA' || g === 'RECHAZADA') && e === 'Pendiente' && <button className="btn" onClick={() => ejecutar(() => api.post(`/solicitudes/${id}/reabrir`, { version_esperada: s.version }), 'Decisión reabierta.')}>Reabrir decisión</button>}
            {sup && e === 'Pendiente' && g !== 'APROBADA' && g !== 'RECHAZADA' && <button className="btn" onClick={() => setAccion('editar')}>Editar</button>}
            {sup && sig && <button className="btn btn-primary" onClick={() => setAccion('avanzar')}>Pasar a «{ETIQUETA[sig]}»</button>}
            {santa && e === 'Pendiente' && g !== 'APROBADA' && <button className="btn btn-peligro ml-auto" onClick={() => setAccion('eliminar')}>Eliminar</button>}
          </div>
          {!sup && <p className="text-xs text-slate-400">Tu rol puede consultar y registrar solicitudes; editar o avanzar entregas requiere un Elfo Supervisor o Santa.</p>}
          {sup && !santa && g === 'PENDIENTE' && <p className="text-xs text-slate-400">Para avanzar la logística, Santa debe aprobar esta solicitud individualmente.</p>}

          <div>
            <h3 className="mb-2 text-sm font-semibold">Historial de la solicitud</h3>
            {d.data!.historial.length === 0 ? <Vacio texto="Sin cambios registrados todavía." /> : (
              <ul className="max-h-48 space-y-1 overflow-auto text-xs">
                {d.data!.historial.map((h) => <li key={h.id} className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${h.autorizado ? 'bg-emerald-400' : 'bg-red-500'}`} /><b>{h.tipo}</b><span className="text-slate-400">{fechaHora(h.ts)}</span><span className="flex-1 truncate text-slate-300">{h.autorizado ? persona(h.actor) : 'escritura directa no autorizada'} · {campos(h.cambios)}</span></li>)}
              </ul>
            )}
          </div>

          {accion === 'editar' && <FormSolicitud titulo="Editar solicitud" inicial={s} onClose={() => setAccion(null)} onGuardar={async (v) => { await api.patch(`/solicitudes/${id}`, { ...v, version_esperada: s.version }); avisar('ok', 'Solicitud actualizada. Queda pendiente de aprobación individual.'); setAccion(null); await d.recargar(); onCambio(); }} />}
          {accion === 'avanzar' && sig && <Confirmar titulo="Actualizar entrega" texto={<>La entrega pasará de <b>{ETIQUETA[e]}</b> a <b>{ETIQUETA[sig]}</b>.</>} ok="Confirmar" onCancel={() => setAccion(null)} onOk={() => ejecutar(() => api.post(`/solicitudes/${id}/entrega`, { estado: sig, version_esperada: s.version }), 'Entrega actualizada.')} />}
          {(accion === 'rechazar' || accion === 'eliminar') && (
            <Confirmar titulo={accion === 'eliminar' ? 'Eliminar solicitud' : 'Rechazar solicitud'} peligro ok={accion === 'eliminar' ? 'Eliminar definitivamente' : 'Rechazar'} onCancel={() => setAccion(null)}
              texto={accion === 'eliminar' ? 'La eliminación queda registrada con tu identidad y su motivo; el registro desaparece de la operación.' : 'La solicitud quedará rechazada y no podrá avanzar en logística hasta que reabras la decisión.'}
              onOk={() => (accion === 'eliminar' ? (motivo.trim().length < 5 ? avisar('error', 'Escribe un motivo de al menos 5 caracteres.') : ejecutar(() => api.del(`/solicitudes/${id}`, { motivo, version_esperada: s.version }), 'Solicitud eliminada.').then(onClose)) : ejecutar(() => api.post(`/solicitudes/${id}/decision`, { decision: 'RECHAZADA', version_esperada: s.version }), 'Solicitud rechazada.'))}>
              {accion === 'eliminar' && <Campo etiqueta="Motivo (obligatorio)"><input className="input" value={motivo} onChange={(x) => setMotivo(x.target.value)} /></Campo>}
            </Confirmar>
          )}
        </div>
      )}
    </Modal>
  );
}

function Vista({ titulo, soloEstado }: { titulo: string; soloEstado?: boolean }) {
  const rol = useStore((s) => s.usuario!.rol);
  const avisar = useStore((s) => s.avisar);
  const [q, setQ] = useState('');
  const [qAplicada, setQA] = useState('');
  const [estado, setEstado] = useState('');
  const [pais, setPais] = useState('');
  const [aprob, setAprob] = useState('');
  const [orden, setOrden] = useState('id_solicitud:asc');
  const [page, setPage] = useState(1);
  const [abierta, setAbierta] = useState<string>();
  const [nueva, setNueva] = useState(false);
  const lista = useQuery(() => api.get<Lista>('/solicitudes', { q: qAplicada, estado, pais, aprobacion: aprob, orden, page, pageSize: 25 }), [qAplicada, estado, pais, aprob, orden, page]);
  const paises = useQuery(() => api.get<{ por_pais: { pais: string }[] }>('/dashboard/operacion'), []);
  const [campo, dir] = orden.split(':');
  const ord = (c: string) => setOrden(campo === c && dir === 'asc' ? `${c}:desc` : `${c}:asc`);
  const th = (c: string, t: string) => <th className="th cursor-pointer select-none" onClick={() => ord(c)} aria-sort={campo === c ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>{t}{campo === c ? (dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>;
  const paginas = lista.data ? Math.max(1, Math.ceil(lista.data.total / lista.data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="mr-auto text-lg font-bold">{titulo}</h2>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setQA(q); }}>
          <input className="input !w-56" placeholder="Buscar nombre, ciudad, regalo, ID…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
          <button className="btn">Buscar</button>
        </form>
        <select className="input !w-44" value={pais} onChange={(e) => (setPage(1), setPais(e.target.value))} aria-label="País"><option value="">Todos los países</option>{paises.data?.por_pais.map((p) => <option key={p.pais}>{p.pais}</option>)}</select>
        <select className="input !w-44" value={estado} onChange={(e) => (setPage(1), setEstado(e.target.value))} aria-label="Estado"><option value="">Todos los estados</option>{ESTADOS.map((e) => <option key={e} value={e}>{ETIQUETA[e]}</option>)}</select>
        <select className="input !w-52" value={aprob} onChange={(e) => (setPage(1), setAprob(e.target.value))} aria-label="Aprobación"><option value="">Todas las aprobaciones</option><option value="PENDIENTE">Pendiente de aprobación</option><option value="APROBADA">Aprobada</option><option value="RECHAZADA">Rechazada</option><option value="NO_REGISTRADA">Lote validado</option></select>
        {!soloEstado && <button className="btn btn-primary" onClick={() => setNueva(true)}>+ Nueva solicitud</button>}
      </div>
      <div className="card !p-0 overflow-x-auto">
        {lista.error ? <div className="p-4"><ErrorBox error={lista.error} reintentar={lista.recargar} /></div> : !lista.data ? <Spinner /> : lista.data.items.length === 0 ? <Vacio texto="No hay solicitudes con esos filtros." /> : (
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-noche-700"><tr>{th('id_solicitud', 'ID')}{th('nombre', 'Destinatario')}{th('ciudad', 'Destino')}{th('regalo', 'Regalo')}{th('cantidad', 'Cant.')}{th('fecha_solicitud', 'Fecha')}<th className="th">Entrega</th>{!soloEstado && <th className="th">Aprobación</th>}<th className="th" /></tr></thead>
            <tbody>
              {lista.data.items.map((s) => (
                <tr key={s.id_solicitud} className="border-b border-noche-700/50 hover:bg-noche-700/30">
                  <td className="td whitespace-nowrap font-mono text-xs" title={s.id_solicitud}>{idCorto(s.id_solicitud)}</td>
                  <td className="td">{s.payload.nombre} {s.payload.apellido}<span className="text-xs text-slate-500"> · {s.payload.edad}</span></td>
                  <td className="td">{s.payload.ciudad}, {s.payload.pais}</td>
                  <td className="td">{s.payload.regalo}</td>
                  <td className="td tabular-nums">{s.payload.cantidad}</td>
                  <td className="td whitespace-nowrap">{s.payload.fecha_solicitud}</td>
                  <td className="td"><EstadoBadge e={s.payload.estado_entrega} /></td>
                  {!soloEstado && <td className="td"><Badge color={gestionColor(s.gestion_efectiva ?? '')}>{GESTION_TXT[s.gestion_efectiva ?? ''] ?? '—'}</Badge></td>}
                  <td className="td"><button className="btn !min-h-0 !py-1" onClick={() => setAbierta(s.id_solicitud)}>{soloEstado ? 'Gestionar' : 'Ver'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {lista.data && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <span>{nf.format(lista.data.total)} resultados</span>
          <span className="flex items-center gap-2"><button className="btn !min-h-0 !py-1" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Anterior</button> Página {page} de {paginas} <button className="btn !min-h-0 !py-1" disabled={page >= paginas} onClick={() => setPage(page + 1)}>Siguiente ›</button></span>
        </div>
      )}
      {abierta && <SolicitudDetalle id={abierta} onClose={() => setAbierta(undefined)} onCambio={() => void lista.recargar()} />}
      {nueva && <FormSolicitud titulo="Nueva solicitud" onClose={() => setNueva(false)} onGuardar={async (v) => { const r = await api.post<Solicitud>('/solicitudes', v); avisar('ok', `Solicitud ${r.id_solicitud} registrada; queda pendiente de aprobación.`); setNueva(false); void lista.recargar(); }} />}
      {rol === 'ELFO_OPERADOR' && <p className="text-xs text-slate-500">Como Elfo Operador puedes consultar y registrar solicitudes.</p>}
    </div>
  );
}

export const Solicitudes = () => <Vista titulo="Solicitudes de regalos" />;
export const Entregas = () => <Vista titulo="Entregas: preparación y envío" soloEstado />;
