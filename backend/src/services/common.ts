import { AppError, conflicto } from '../domain/errors';
import { hashEditable } from '../domain/hash';
import type { Solicitud } from '../domain/types';
import { CondFailed, type Ctx, type Item, type TxOp } from '../ports';

export type GestionEfectiva = 'APROBADA' | 'RECHAZADA' | 'PENDIENTE' | 'NO_REGISTRADA';

export const iso = (ctx: Ctx) => ctx.now().toISOString();
export const nuevaOperacion = (ctx: Ctx) => `OP-${ctx.uuid()}`;

/** Elemento de control: la escritura ordinaria solo prospera si el modo es NORMAL en la misma transacción. */
export const CHECK_NORMAL: TxOp = {
  t: 'configuracion',
  op: 'check',
  key: { pk: 'MODO', sk: 'A' },
  cond: [{ kind: 'eq', field: 'modo', value: 'NORMAL' }],
};

/** Ejecuta una transacción de escritura ordinaria y traduce el fallo de condición en un error comprensible. */
export async function escribir(ctx: Ctx, ops: TxOp[]): Promise<void> {
  try {
    await ctx.db.transact(ops);
  } catch (e) {
    if (!(e instanceof CondFailed)) throw e;
    const modo = await ctx.db.table('configuracion').get('MODO', 'A');
    if (modo?.modo !== 'NORMAL')
      throw new AppError(423, 'MODO_SEGURO', 'La aplicación está en modo SEGURO (o no se pudo comprobar): las escrituras ordinarias están bloqueadas.');
    throw conflicto('El registro cambió mientras lo editabas. Recarga e inténtalo de nuevo.', 'CONFLICTO_VERSION');
  }
}

/**
 * Estado de gestión según las aprobaciones PROTEGIDAS (tabla Aprobaciones), nunca según la etiqueta
 * editable de la fila: una aprobación queda ligada al hash de los campos editables, de modo que
 * cualquier edición posterior la invalida.
 */
export function gestionEfectiva(s: Solicitud, individual?: Item, lote?: Item): GestionEfectiva {
  const h = hashEditable(s);
  if (individual) {
    if (individual.decision === 'PENDIENTE') return 'PENDIENTE';
    return individual.hash === h ? (individual.decision as GestionEfectiva) : 'PENDIENTE';
  }
  return lote?.hashes?.[s.id_solicitud] === h ? 'NO_REGISTRADA' : 'PENDIENTE';
}

export async function gestionDe(ctx: Ctx, s: Solicitud): Promise<GestionEfectiva> {
  const ap = ctx.db.table('aprobaciones');
  const [ind, lote] = await Promise.all([ap.get(`SOLICITUD#${s.id_solicitud}`, 'ACTUAL'), ap.get('LOTE#INICIAL', 'ACTUAL')]);
  return gestionEfectiva(s, ind, lote);
}

export async function obtenerSolicitud(ctx: Ctx, id: string): Promise<Solicitud | undefined> {
  return (await ctx.db.table('solicitudes').get(id, 'A')) as Solicitud | undefined;
}

export const LIMITE_PLAN = 150;
