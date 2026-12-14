import { AppError, conflicto } from '../domain/errors';
import { canonical, hashContenido, sha256 } from '../domain/hash';
import { CAMPOS_EDITABLES } from '../domain/types';
import type { Ctx, Item } from '../ports';

export type TipoReferencia = 'CHECKPOINT' | 'HISTORIAL_PREVIO';
export type Accion = 'RESTAURAR' | 'RECREAR' | 'SIN_CAMBIOS' | 'CONFLICTO' | 'SIN_FUENTE';

export interface Fuente {
  key: string;
  versionId: string;
}
export interface ReferenciaId {
  objetivo: Item | null;
  fuente: Fuente | null;
  motivo?: string;
  posteriorLegitimo?: boolean;
}

export const planPk = (id: string) => `PLAN#${id}`;
export const revSk = (n: number) => `REV#${String(n).padStart(4, '0')}`;

/** Agregado comparable (sin metadatos técnicos: versión, operación, actor, fecha). */
export const agregado = (s: Item) => ({
  id_solicitud: s.id_solicitud,
  schemaVersion: s.schemaVersion,
  payload: s.payload,
  gestion: s.gestion,
  origen: s.origen,
});
export const mismoAgregado = (a: Item, b: Item) => canonical(agregado(a).payload) === canonical(agregado(b).payload) && canonical(a.gestion) === canonical(b.gestion);

export function diferencias(esperado: Item, actual?: Item | null) {
  const out: Record<string, { esperado: unknown; actual: unknown }> = {};
  const campos = [...CAMPOS_EDITABLES, 'fecha_solicitud', 'estado_entrega'] as const;
  for (const c of campos) {
    const e = esperado.payload?.[c];
    const a = actual?.payload?.[c];
    if (canonical(e) !== canonical(a)) out[c] = { esperado: e, actual: a };
  }
  if (canonical(esperado.gestion?.aprobacion) !== canonical(actual?.gestion?.aprobacion))
    out['gestion.aprobacion'] = { esperado: esperado.gestion?.aprobacion, actual: actual?.gestion?.aprobacion };
  return out;
}

/** La huella protege acciones, fuentes, objetivos y observado de la revisión exacta. */
export function huellaPlan(rev: Item): string {
  return sha256(
    canonical({
      incidenteId: rev.incidenteId ?? null,
      referencia: rev.referencia,
      revision: rev.revision,
      acciones: (rev.acciones as any[]).map((a) => ({
        id: a.id,
        accion: a.accion,
        fuente: a.fuente,
        objetivo_hash: a.objetivo_hash,
        observado_hash: a.observado_hash,
      })),
    }),
  );
}

/** Carga el checkpoint del lote inicial y comprueba su integridad contra el hash guardado. */
export async function cargarCheckpoint(ctx: Ctx) {
  const resumen = await ctx.db.table('configuracion').get('LOTE', 'RESUMEN');
  if (!resumen?.checkpoint) throw conflicto('No hay checkpoint inicial cargado.', 'SIN_CHECKPOINT');
  const ref: Fuente = resumen.checkpoint;
  const cp = await ctx.evidence.getJson<{ items: Record<string, Item> }>('boveda', ref);
  if (!cp) throw new AppError(409, 'EVIDENCIA_NO_DISPONIBLE', 'El checkpoint inicial no está disponible en la bóveda.');
  if (sha256(canonical(cp.items)) !== resumen.checkpoint_hash)
    throw new AppError(409, 'REFERENCIA_ALTERADA', 'El checkpoint no coincide con su hash registrado: referencia no confiable.');
  return { ref, items: cp.items };
}

export async function cargarReferencias(ctx: Ctx, tipo: TipoReferencia, ids: string[]): Promise<Map<string, ReferenciaId>> {
  const out = new Map<string, ReferenciaId>();
  if (tipo === 'CHECKPOINT') {
    const { ref, items } = await cargarCheckpoint(ctx);
    for (const id of ids) {
      const it = items[id];
      out.set(id, it ? { objetivo: it, fuente: ref } : { objetivo: null, fuente: null, motivo: 'El registro no existe en el checkpoint inicial.' });
    }
    return out;
  }
  for (const id of ids) {
    const eventos = await ctx.db.table('historial').query(id);
    const sospechoso = eventos.find((e) => e.autorizado === false);
    if (!sospechoso) {
      out.set(id, { objetivo: null, fuente: null, motivo: 'No hay un evento sospechoso en el historial de este registro.' });
      continue;
    }
    if (!sospechoso.antes || !sospechoso.evidencia) {
      out.set(id, { objetivo: null, fuente: null, motivo: sospechoso.antes ? 'La evidencia aún no está archivada en la bóveda.' : 'El evento sospechoso es un alta: no hay versión previa.' });
      continue;
    }
    const ev = await ctx.evidence.getJson<{ antes: Item | null }>('boveda', sospechoso.evidencia);
    if (!ev?.antes) {
      out.set(id, { objetivo: null, fuente: null, motivo: 'La evidencia protegida no está disponible.' });
      continue;
    }
    const posterior = eventos.some((e) => e.ts > sospechoso.ts && e.autorizado === true && e.operacion_id && !String(e.operacion_id).startsWith('RESCATE:'));
    out.set(id, { objetivo: ev.antes, fuente: sospechoso.evidencia, posteriorLegitimo: posterior, motivo: posterior ? 'Hay un cambio legítimo posterior sobre el mismo registro.' : undefined });
  }
  return out;
}

export const hashDe = (it: Item | null | undefined) => (it ? hashContenido({ id_solicitud: it.id_solicitud, payload: it.payload }) : null);

/** Revisión aprobada y comprobada: aprobación existente + huella recalculada sobre el contenido almacenado. */
export async function cargarPlanAprobado(ctx: Ctx, planId: string, revision: number) {
  const planes = ctx.db.table('planes');
  const rev = await planes.get(planPk(planId), revSk(revision));
  if (!rev) throw new AppError(404, 'PLAN_NO_ENCONTRADO', 'No existe esa revisión del plan.');
  const ap = await ctx.db.table('aprobaciones').get(planPk(planId), revSk(revision));
  if (!ap) throw new AppError(409, 'REVISION_NO_AUTORIZADA', 'Esa revisión no tiene aprobación de Santa.');
  const calculada = huellaPlan(rev);
  if (calculada !== ap.huella || calculada !== rev.huella)
    throw new AppError(409, 'REVISION_NO_AUTORIZADA', 'El contenido del plan cambió después de aprobarlo: la huella no coincide con la autorización.');
  return { rev, aprobacion: ap };
}
