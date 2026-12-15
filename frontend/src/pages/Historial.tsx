import { useState } from 'react';
import { Badge, ErrorBox, Spinner, Vacio } from '../components/ui';
import { api } from '../lib/api';
import { campos, fechaHora, idCorto, nf, persona } from '../lib/format';
import { useQuery } from '../lib/useQuery';

interface Cambio { id: string; evento: string; tipo: string; ts: string; autorizado: boolean; actor: string; operacion_id: string; cambios: Record<string, unknown>; archivo: string; evidencia: { key: string; versionId?: string } | null }

export function Historial() {
  const [aut, setAut] = useState('');
  const [id, setId] = useState('');
  const [idAp, setIdAp] = useState('');
  const [page, setPage] = useState(1);
  const h = useQuery(() => api.get<{ total: number; items: Cambio[]; pageSize: number }>('/libro-cambios', { autorizado: aut, id: idAp, page, pageSize: 25 }), [aut, idAp, page], { cada: 15_000 });
  const paginas = h.data ? Math.max(1, Math.ceil(h.data.total / h.data.pageSize)) : 1;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="mr-auto text-lg font-bold">Historial de cambios</h2>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setIdAp(id.trim()); }}><input className="input !w-44" placeholder="Filtrar por ID" value={id} onChange={(e) => setId(e.target.value)} aria-label="ID" /><button className="btn">Filtrar</button></form>
        <select className="input !w-52" value={aut} onChange={(e) => (setPage(1), setAut(e.target.value))} aria-label="Autorización"><option value="">Todos los cambios</option><option value="true">Solo autorizados</option><option value="false">Solo no autorizados</option></select>
      </div>
      <div className="card !p-0 overflow-x-auto">
        {h.error ? <div className="p-4"><ErrorBox error={h.error} reintentar={h.recargar} /></div> : !h.data ? <Spinner /> : h.data.items.length === 0 ? <Vacio texto="No hay cambios con esos filtros." /> : (
          <table className="w-full min-w-[760px]"><thead className="border-b border-noche-700"><tr><th className="th">Fecha</th><th className="th">Registro</th><th className="th">Tipo</th><th className="th">Origen</th><th className="th">Campos</th><th className="th">Evidencia</th></tr></thead>
            <tbody>{h.data.items.map((c) => (
              <tr key={c.evento + c.ts} className="border-b border-noche-700/50">
                <td className="td whitespace-nowrap text-xs">{fechaHora(c.ts)}</td><td className="td whitespace-nowrap font-mono text-xs" title={c.id}>{idCorto(c.id)}</td>
                <td className="td">{c.tipo === 'INSERT' ? 'Alta' : c.tipo === 'REMOVE' ? 'Eliminación' : 'Modificación'}</td>
                <td className="td"><Badge color={c.autorizado ? 'verde' : 'rojo'}>{c.autorizado ? `Autorizado · ${persona(c.actor)}` : 'Escritura directa'}</Badge></td>
                <td className="td max-w-[220px] truncate text-xs text-slate-300">{campos(c.cambios)}</td>
                <td className="td text-xs">{c.evidencia ? <span title={c.evidencia.key}>Archivada{c.evidencia.versionId ? ' (versión)' : ''}</span> : <span className="text-slate-500">{c.archivo}</span>}</td>
              </tr>))}</tbody></table>
        )}
      </div>
      {h.data && <div className="flex items-center justify-between text-sm text-slate-400"><span>{nf.format(h.data.total)} cambios</span><span className="flex items-center gap-2"><button className="btn !min-h-0 !py-1" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>Página {page} de {paginas}<button className="btn !min-h-0 !py-1" disabled={page >= paginas} onClick={() => setPage(page + 1)}>›</button></span></div>}
    </div>
  );
}
