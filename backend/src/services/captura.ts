import { canonical } from '../domain/hash';
import { notificarIncidente } from './notificaciones';
import { CondFailed, type Ctx, type EventoCambio, type Item } from '../ports';

const PREF_AUTORIZADOS = ['OP-', 'IMPORTACION:', 'RESCATE:'];
const esOperacionApp = (op?: string) => !!op && PREF_AUTORIZADOS.some((p) => op.startsWith(p));

function diff(antes?: Item, despues?: Item) {
  const out: Record<string, { antes: unknown; despues: unknown }> = {};
  const a = { ...(antes?.payload ?? {}), aprobacion: antes?.gestion?.aprobacion };
  const d = { ...(despues?.payload ?? {}), aprobacion: despues?.gestion?.aprobacion };
  for (const k of new Set([...Object.keys(a), ...Object.keys(d)])) {
    if (canonical((a as any)[k]) !== canonical((d as any)[k])) out[k] = { antes: (a as any)[k], despues: (d as any)[k] };
  }
  return out;
}

/** Una escritura es "autorizada" si deja la huella de una operación de la aplicación (o tiene tombstone). */
async function clasificar(ctx: Ctx, ev: EventoCambio): Promise<boolean> {
  if (ev.kind === 'INSERT') return esOperacionApp(ev.despues?.operacion_id);
  if (ev.kind === 'MODIFY')
    return (
      esOperacionApp(ev.despues?.operacion_id) &&
      ev.despues?.operacion_id !== ev.antes?.operacion_id &&
      ev.despues?.version === (ev.antes?.version ?? 0) + 1
    );
  const t = await ctx.db.table('aprobaciones').get(`ELIMINACION#${ev.id}`, 'A');
  return !!t && t.version === ev.antes?.version;
}

async function abrirIncidente(ctx: Ctx, inc: Item) {
  const t = ctx.db.table('incidentes');
  const previo = await t.get(inc.pk, 'A');
  await t.put({ ...inc, sk: 'A', estado: previo?.estado ?? 'ABIERTO', creado_en: previo?.creado_en ?? inc.creado_en });
  if (!previo) await notificarIncidente(ctx, inc); // solo el primer aviso: los reintentos y nuevas filas de la misma ventana no repiten correo
}

export interface ResultadoCaptura {
  historial: 'NUEVO' | 'DUPLICADO';
  archivo: 'ARCHIVADO' | 'PENDIENTE';
  autorizado: boolean;
}

/**
 * Procesa un evento de cambio de forma idempotente y reanudable:
 * 1) persiste en Historial (clave determinista), 2) evalúa el detector, 3) archiva en la bóveda.
 * Repetir el evento no duplica evidencias, contadores ni incidentes.
 */
export async function procesarEvento(ctx: Ctx, ev: EventoCambio): Promise<ResultadoCaptura> {
  const autorizado = await clasificar(ctx, ev);
  const sk = `${ev.ts}#${ev.eventId}`;
  const hist = ctx.db.table('historial');
  const base: Item = {
    pk: ev.id,
    sk,
    eventId: ev.eventId,
    tipo: ev.kind,
    ts: ev.ts,
    autorizado,
    operacion_id: (ev.kind === 'REMOVE' ? ev.antes : ev.despues)?.operacion_id,
    actor: autorizado ? (ev.kind === 'REMOVE' ? 'SANTA/APLICACION' : ev.despues?.actualizado_por) : 'ESCRITURA_DIRECTA',
    cambios: diff(ev.antes, ev.despues),
    antes: ev.antes ?? null,
    despues: ev.despues ?? null,
    estado_archivo: 'PENDIENTE',
  };
  let resultado: ResultadoCaptura['historial'] = 'NUEVO';
  let item: Item = base;
  try {
    await hist.put(base, [{ kind: 'absent' }]);
  } catch (e) {
    if (!(e instanceof CondFailed)) throw e;
    resultado = 'DUPLICADO';
    item = (await hist.get(ev.id, sk)) ?? base;
  }

  await evaluarDetector(ctx, ev, autorizado);

  if (item.estado_archivo !== 'ARCHIVADO') {
    const ref = await ctx.evidence.putJson('boveda', `historial/${ev.id}/${sk}.json`, {
      id: ev.id,
      eventId: ev.eventId,
      tipo: ev.kind,
      ts: ev.ts,
      autorizado,
      antes: ev.antes ?? null,
      despues: ev.despues ?? null,
    });
    item = { ...item, estado_archivo: 'ARCHIVADO', evidencia: ref };
    await hist.put(item);
  }
  return { historial: resultado, archivo: item.estado_archivo, autorizado };
}

async function evaluarDetector(ctx: Ctx, ev: EventoCambio, autorizado: boolean) {
  if (autorizado) return;
  const inc = ctx.db.table('incidentes');
  const { umbralEliminaciones, ventanaSegundos } = ctx.cfg;
  if (ev.kind === 'REMOVE') {
    const ventana = Math.floor(Date.parse(ev.ts) / 1000 / ventanaSegundos) * ventanaSegundos;
    try {
      await inc.put({ pk: `DEL#${ventana}`, sk: ev.id, eventId: ev.eventId, ts: ev.ts }, [{ kind: 'absent' }]);
    } catch (e) {
      if (!(e instanceof CondFailed)) throw e;
    }
    const afectados = (await inc.query(`DEL#${ventana}`)).map((i) => i.sk).sort();
    if (afectados.length >= umbralEliminaciones) {
      await abrirIncidente(ctx, {
        pk: `INC-DEL-${ventana}`,
        sk: 'A',
        tipo: 'ELIMINACIONES_MASIVAS',
        criticidad: 'ALTA',
        motivo: `${afectados.length} eliminaciones de filas distintas sin tombstone dentro de ${ventanaSegundos} s (umbral ${umbralEliminaciones}).`,
        regla: { umbral: umbralEliminaciones, ventana_s: ventanaSegundos },
        afectados,
        creado_en: ctx.now().toISOString(),
        cobertura: 'Historial y bóveda según estado de captura',
      });
    }
  } else if (ev.kind === 'MODIFY') {
    await abrirIncidente(ctx, {
      pk: `INC-MOD-${ev.id}-${ev.eventId}`.slice(0, 120),
      sk: 'A',
      tipo: 'MODIFICACION_SOSPECHOSA',
      criticidad: 'MEDIA',
      motivo: 'Cambio de campos sin operación de la aplicación (versión u operación sin avanzar). Es una señal, no una prueba de intención.',
      regla: { criterio: 'sin operacion_id nuevo / version+1' },
      afectados: [ev.id],
      creado_en: ctx.now().toISOString(),
      cobertura: 'Evidencia archivada en la bóveda cuando el estado de captura es OK',
    });
  } else {
    await abrirIncidente(ctx, {
      pk: `INC-INS-${ev.id}-${ev.eventId}`.slice(0, 120),
      sk: 'A',
      tipo: 'ALTA_DIRECTA',
      criticidad: 'BAJA',
      motivo: 'Alta de fila sin operación de la aplicación. Requiere seguimiento informativo.',
      regla: { criterio: 'insert sin operacion_id' },
      afectados: [ev.id],
      creado_en: ctx.now().toISOString(),
      cobertura: 'Evidencia archivada en la bóveda cuando el estado de captura es OK',
    });
  }
}

/** Estado de captura visible en la UI: nunca se declara cobertura completa con evidencia pendiente. */
export async function estadoCaptura(ctx: Ctx) {
  const h = await ctx.db.table('historial').scan();
  const limite = ctx.now().getTime() - 60_000;
  const pendientes = h.filter((i) => i.estado_archivo !== 'ARCHIVADO');
  const atrasados = pendientes.filter((i) => Date.parse(i.ts) < limite);
  return {
    estado: atrasados.length ? 'RETRASADA' : pendientes.length ? 'PROCESANDO' : 'OPERATIVA',
    eventos: h.length,
    pendientes: pendientes.length,
    atrasados: atrasados.length,
  } as const;
}
