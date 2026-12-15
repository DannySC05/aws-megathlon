import { AppError, conflicto, invalido, noEncontrado } from '../domain/errors';
import { exigir } from '../domain/rules';
import type { Usuario } from '../domain/types';
import { CondFailed, type Ctx, type Item } from '../ports';
import { estadoCaptura } from './captura';
import { leerAuto } from './autoproteccion';
import { coordenadas } from '../data/geo';
import { ubicacionesAprendidas } from './ops';
import { notificarIncidente } from './notificaciones';
import { iso, obtenerSolicitud, LIMITE_PLAN } from './common';
import { cargarReferencias, hashDe, huellaPlan, mismoAgregado, planPk, revSk, type Accion, type TipoReferencia } from './rescate-comun';

const esIncidente = (i: Item) => i.sk === 'A' && i.pk.startsWith('INC-');

async function planesPorIncidente(ctx: Ctx) {
  const heads = (await ctx.db.table('planes').scan()).filter((i) => i.sk === 'HEAD');
  const m = new Map<string, Item[]>();
  for (const h of heads) if (h.incidenteId) m.set(h.incidenteId, [...(m.get(h.incidenteId) ?? []), h]);
  return m;
}

export async function listarIncidentes(ctx: Ctx, u: Usuario) {
  exigir(u.rol, 'seguridad');
  const planes = await planesPorIncidente(ctx);
  const inc = (await ctx.db.table('incidentes').scan()).filter(esIncidente);
  // Número legible por orden de detección (#1, #2…). El ID real sigue siendo determinista para no duplicar incidentes.
  const orden = [...inc].sort((a, b) => (a.creado_en < b.creado_en ? -1 : a.creado_en > b.creado_en ? 1 : a.pk < b.pk ? -1 : 1));
  const numero = new Map(orden.map((i, k) => [i.pk, k + 1]));
  return inc
    .map((i) => {
      const ps = planes.get(i.pk) ?? [];
      const estado = ps.some((p) => p.estado === 'EXITO') ? 'RESUELTO' : ps.length ? 'EN_RESCATE' : 'ABIERTO';
      return { id: i.pk, numero: numero.get(i.pk)!, tipo: i.tipo, criticidad: i.criticidad, motivo: i.motivo, regla: i.regla, afectados: i.afectados, creado_en: i.creado_en, cobertura: i.cobertura, estado, planes: ps.map((p) => p.pk.slice(5)) };
    })
    .sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
}

export async function obtenerIncidente(ctx: Ctx, u: Usuario, id: string) {
  exigir(u.rol, 'seguridad');
  const todos = await listarIncidentes(ctx, u);
  const i = todos.find((x) => x.id === id);
  if (!i) throw noEncontrado('No existe ese incidente.');
  return i;
}

/** Reporte manual: la regla no reconoce todos los ataques (p. ej. modificaciones aisladas). */
export async function reportarIncidente(ctx: Ctx, u: Usuario, body: any) {
  exigir(u.rol, 'seguridad');
  const ids: unknown = body?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > LIMITE_PLAN || ids.some((x) => typeof x !== 'string')) throw invalido(`"ids" debe ser una lista de 1 a ${LIMITE_PLAN} identificadores.`);
  const crit = body?.criticidad ?? 'MEDIA';
  if (!['BAJA', 'MEDIA', 'ALTA'].includes(crit)) throw invalido('Criticidad inválida.');
  const motivo = String(body?.motivo ?? '').trim();
  if (motivo.length < 5) throw invalido('Describe el motivo (mínimo 5 caracteres).');
  const id = `INC-MAN-${ctx.uuid().slice(0, 8)}`;
  // Persistido por la función de Planes (reporte humano); la captura es la única que crea incidentes automáticos.
  await ctx.db.table('incidentes').put(
    { pk: id, sk: 'A', tipo: 'MANUAL', criticidad: crit, motivo, regla: { reportado_por: u.usuario }, afectados: [...new Set(ids as string[])].sort(), creado_en: iso(ctx), estado: 'ABIERTO', cobertura: 'Reporte manual de Santa' },
    [{ kind: 'absent' }],
  );
  await notificarIncidente(ctx, (await ctx.db.table('incidentes').get(id, 'A'))!);
  return obtenerIncidente(ctx, u, id);
}

export async function referencias(ctx: Ctx, u: Usuario) {
  exigir(u.rol, 'seguridad');
  const r = await ctx.db.table('configuracion').get('LOTE', 'RESUMEN');
  const lote = await ctx.db.table('aprobaciones').get('LOTE#INICIAL', 'ACTUAL');
  return [
    { tipo: 'CHECKPOINT', etiqueta: 'Lote inicial validado (checkpoint de la bóveda)', disponible: !!r?.checkpoint, validado: !!lote, fuente: r?.checkpoint ?? null, huella: r?.checkpoint_hash ?? null },
    { tipo: 'HISTORIAL_PREVIO', etiqueta: 'Versión previa al incidente (historial protegido)', disponible: true, validado: true, fuente: null, huella: null },
  ];
}

async function construirRevision(ctx: Ctx, u: Usuario, planId: string, revision: number, incidenteId: string | null, ids: string[], tipo: TipoReferencia): Promise<Item> {
  const refs = await cargarReferencias(ctx, tipo, ids);
  const acciones: any[] = [];
  for (const id of ids) {
    const cur = await obtenerSolicitud(ctx, id);
    const r = refs.get(id)!;
    let accion: Accion;
    let motivo = r.motivo;
    if (!r.objetivo) accion = 'SIN_FUENTE';
    else if (cur && mismoAgregado(cur, r.objetivo)) accion = 'SIN_CAMBIOS';
    else if (r.posteriorLegitimo) accion = 'CONFLICTO';
    else if (!cur) accion = 'RECREAR';
    else accion = 'RESTAURAR';
    if (accion === 'SIN_CAMBIOS') motivo = 'El registro ya coincide con la referencia.';
    acciones.push({
      id,
      accion,
      motivo,
      fuente: r.fuente,
      objetivo: r.objetivo
        ? { id_solicitud: r.objetivo.id_solicitud, schemaVersion: r.objetivo.schemaVersion, payload: r.objetivo.payload, gestion: r.objetivo.gestion, origen: r.objetivo.origen }
        : null,
      objetivo_hash: hashDe(r.objetivo),
      observado: cur ? { version: cur.version, payload: cur.payload, gestion: cur.gestion } : null,
      observado_hash: hashDe(cur),
    });
  }
  const rev: Item = { pk: planPk(planId), sk: revSk(revision), planId, revision, incidenteId, referencia: { tipo }, acciones, creado_por: u.usuario, creado_en: iso(ctx) };
  rev.huella = huellaPlan(rev);
  return rev;
}

/** Prepara un plan versionado. No modifica Solicitudes. */
export async function crearPlan(ctx: Ctx, u: Usuario, body: any) {
  exigir(u.rol, 'rescate');
  const tipo = body?.referencia as TipoReferencia;
  if (tipo !== 'CHECKPOINT' && tipo !== 'HISTORIAL_PREVIO') throw invalido('"referencia" debe ser CHECKPOINT o HISTORIAL_PREVIO.');
  let ids: string[] = body?.ids ?? [];
  let incidenteId: string | null = null;
  if (body?.incidenteId) {
    incidenteId = String(body.incidenteId);
    const inc = await obtenerIncidente(ctx, u, incidenteId);
    if (!Array.isArray(body?.ids) || !body.ids.length) ids = inc.afectados; // la recuperación automática indica solo las filas que faltan
  }
  if (!Array.isArray(ids) || !ids.length) throw invalido('Indica un incidente o una lista de ids.');
  if (ids.length > LIMITE_PLAN) throw invalido(`Un plan admite como máximo ${LIMITE_PLAN} registros; divide el rescate.`);
  // ID legible y secuencial (PLAN-0001…): el contador sube en la misma transacción que la revisión 1.
  const planes = ctx.db.table('planes');
  let planId = '';
  let rev: Item | undefined;
  for (let intento = 0; intento < 5 && !rev; intento++) {
    const cont = await planes.get('CONTADOR', 'PLAN');
    const n = (Number(cont?.valor) || 0) + 1;
    planId = `PLAN-${String(n).padStart(4, '0')}`;
    const r = await construirRevision(ctx, u, planId, 1, incidenteId, ids, tipo);
    try {
      await ctx.db.transact([
        { t: 'planes', op: 'put', item: { pk: 'CONTADOR', sk: 'PLAN', valor: n }, cond: cont ? [{ kind: 'eq', field: 'valor', value: cont.valor }] : [{ kind: 'absent' }] },
        { t: 'planes', op: 'put', item: r, cond: [{ kind: 'absent' }] },
      ]);
      rev = r;
    } catch (e) {
      if (!(e instanceof CondFailed)) throw e;
    }
  }
  if (!rev) throw conflicto('Muchos planes simultáneos; inténtalo de nuevo.', 'CONTADOR_OCUPADO');
  await ctx.db.table('planes').put({ pk: planPk(planId), sk: 'HEAD', planId, incidenteId, revisionActual: 1, estado: 'BORRADOR', referencia: rev.referencia, creado_por: u.usuario, creado_en: iso(ctx) });
  return obtenerPlan(ctx, u, planId);
}

/** Editar/recalcular el plan crea otra revisión: la aprobación anterior deja de aplicar. */
export async function revisarPlan(ctx: Ctx, u: Usuario, planId: string, body: any) {
  exigir(u.rol, 'rescate');
  const head = await ctx.db.table('planes').get(planPk(planId), 'HEAD');
  if (!head) throw noEncontrado('No existe ese plan.');
  if (head.estado === 'EN_EJECUCION') throw conflicto('El plan está en ejecución.', 'EN_EJECUCION');
  const actual = await ctx.db.table('planes').get(planPk(planId), revSk(head.revisionActual));
  const tipo = (body?.referencia ?? actual!.referencia.tipo) as TipoReferencia;
  const ids = (actual!.acciones as any[]).map((a) => a.id);
  const n = head.revisionActual + 1;
  const rev = await construirRevision(ctx, u, planId, n, head.incidenteId, ids, tipo);
  await ctx.db.table('planes').put(rev, [{ kind: 'absent' }]);
  await ctx.db.table('planes').put({ ...head, revisionActual: n, estado: 'BORRADOR', referencia: rev.referencia, reporte: undefined });
  return obtenerPlan(ctx, u, planId);
}

export async function listarPlanes(ctx: Ctx, u: Usuario) {
  exigir(u.rol, 'rescate');
  const heads = (await ctx.db.table('planes').scan()).filter((i) => i.sk === 'HEAD');
  return heads.map((h) => ({ id: h.planId, incidenteId: h.incidenteId, revision: h.revisionActual, estado: h.estado, creado_por: h.creado_por, creado_en: h.creado_en })).sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
}

export async function obtenerPlan(ctx: Ctx, u: Usuario, planId: string) {
  exigir(u.rol, 'rescate');
  const filas = await ctx.db.table('planes').query(planPk(planId));
  const head = filas.find((f) => f.sk === 'HEAD');
  if (!head) throw noEncontrado('No existe ese plan.');
  const rev = filas.find((f) => f.sk === revSk(head.revisionActual))!;
  const ap = await ctx.db.table('aprobaciones').get(planPk(planId), revSk(head.revisionActual));
  const r = head.revisionActual;
  return {
    id: planId,
    incidenteId: head.incidenteId,
    estado: head.estado,
    revision: r,
    referencia: rev.referencia,
    huella: rev.huella,
    creado_por: rev.creado_por,
    creado_en: rev.creado_en,
    acciones: rev.acciones,
    aprobacion: ap ? { aprobado_por: ap.actor, ts: ap.ts, huella: ap.huella } : null,
    recibos: filas.filter((f) => f.sk.startsWith(`REC#r${r}#`)).map((f) => ({ id: f.registro, resultado: f.resultado, motivo: f.motivo, ts: f.ts })),
    verificacion: filas.filter((f) => f.sk.startsWith(`VER#r${r}#`)).map((f) => ({ id: f.registro, resultado: f.resultado, diferencias: f.diferencias })),
    ejecucion: filas.find((f) => f.sk === `EXEC#r${r}`) ?? null,
    reporte: head.reporte ?? null,
    revisiones: filas.filter((f) => f.sk.startsWith('REV#')).map((f) => ({ revision: f.revision, huella: f.huella, creado_en: f.creado_en })),
  };
}

export async function libroDeCambios(ctx: Ctx, u: Usuario, f: { id?: string; autorizado?: string; page?: number; pageSize?: number }) {
  exigir(u.rol, 'seguridad');
  let h: Item[] = f.id ? await ctx.db.table('historial').query(f.id) : await ctx.db.table('historial').scan();
  if (f.autorizado === 'true') h = h.filter((x) => x.autorizado === true);
  if (f.autorizado === 'false') h = h.filter((x) => x.autorizado === false);
  h.sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0));
  const page = Math.max(1, Number(f.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(f.pageSize) || 25));
  return {
    total: h.length,
    page,
    pageSize,
    items: h.slice((page - 1) * pageSize, page * pageSize).map((x) => ({
      id: x.pk,
      evento: x.eventId,
      tipo: x.tipo,
      ts: x.ts,
      autorizado: x.autorizado,
      actor: x.actor,
      operacion_id: x.operacion_id,
      cambios: x.cambios,
      archivo: x.estado_archivo,
      evidencia: x.evidencia ?? null,
    })),
  };
}

export async function dashboardProteccion(ctx: Ctx, u: Usuario) {
  exigir(u.rol, 'seguridad');
  const [captura, incidentes, modo, lote, planes, integ] = await Promise.all([
    estadoCaptura(ctx),
    listarIncidentes(ctx, u),
    ctx.db.table('configuracion').get('MODO', 'A'),
    ctx.db.table('aprobaciones').get('LOTE#INICIAL', 'ACTUAL'),
    listarPlanes(ctx, u),
    ctx.db.table('planes').scan().then((r) => r.filter((x) => x.pk.startsWith('INTEG#')).sort((a, b) => (a.ts < b.ts ? 1 : -1))[0]),
  ]);
  const h = (await ctx.db.table('historial').scan()).sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, 12);
  const [auto, ataques] = await Promise.all([leerAuto(ctx), ataquesEnVivo(ctx, incidentes)]);
  return {
    autoproteccion: auto,
    ataques,
    observado_en: iso(ctx),
    captura,
    modo: modo?.modo ?? 'SEGURO',
    proteccion_evidencias: ctx.evidence.proteccion,
    lote_validado: !!lote,
    incidentes: {
      abiertos: incidentes.filter((i) => i.estado === 'ABIERTO').length,
      en_rescate: incidentes.filter((i) => i.estado === 'EN_RESCATE').length,
      resueltos: incidentes.filter((i) => i.estado === 'RESUELTO').length,
      total: incidentes.length,
      ultimo: incidentes.find((i) => i.estado !== 'RESUELTO') ?? null,
    },
    rescates_en_curso: planes.filter((p) => p.estado === 'EN_EJECUCION').length,
    planes_pendientes: planes.filter((p) => p.estado === 'BORRADOR').length,
    cambios_registrados: captura.eventos,
    integridad: integ ? { ts: integ.ts, resumen: integ.resumen } : null,
    actividad: h.map((x) => ({ id: x.pk, tipo: x.tipo, ts: x.ts, autorizado: x.autorizado, actor: x.actor, cambios: Object.keys(x.cambios ?? {}) })),
  };
}

/** Ciudades afectadas por incidentes abiertos, en rescate o resueltos hace pocos minutos: alimenta la animación del globo. */
async function ataquesEnVivo(ctx: Ctx, incidentes: Awaited<ReturnType<typeof listarIncidentes>>) {
  const limite = ctx.now().getTime() - 5 * 60_000;
  const activos = incidentes.filter((i) => i.estado !== 'RESUELTO' || Date.parse(i.creado_en) > limite).slice(0, 8);
  if (!activos.length) return [];
  const aprendidas = await ubicacionesAprendidas(ctx);
  const acc = new Map<string, { pais: string; ciudad: string; lat: number; lon: number; estado: string; registros: Set<string>; incidentes: Set<number>; tipo: string }>();
  const rank: Record<string, number> = { ABIERTO: 3, EN_RESCATE: 2, RESUELTO: 1 };
  for (const inc of activos) {
    for (const id of (inc.afectados as string[]).slice(0, 80)) {
      let payload: any = (await obtenerSolicitud(ctx, id))?.payload;
      if (!payload) {
        const ev = (await ctx.db.table('historial').query(id)).sort((a, b) => (a.ts < b.ts ? 1 : -1));
        payload = ev.map((e) => e.antes?.payload ?? e.despues?.payload).find(Boolean);
      }
      if (!payload?.pais || !payload?.ciudad) continue;
      const c = coordenadas(payload.pais, payload.ciudad, aprendidas);
      if (!c) continue;
      const k = `${payload.pais}|${payload.ciudad}`;
      const prev = acc.get(k) ?? { pais: payload.pais, ciudad: payload.ciudad, lat: c.lat, lon: c.lon, estado: inc.estado, registros: new Set<string>(), incidentes: new Set<number>(), tipo: inc.tipo };
      if (rank[inc.estado] > rank[prev.estado]) prev.estado = inc.estado;
      prev.registros.add(id);
      prev.incidentes.add(inc.numero);
      acc.set(k, prev);
    }
  }
  return [...acc.values()].map((a) => ({ pais: a.pais, ciudad: a.ciudad, lat: a.lat, lon: a.lon, estado: a.estado, tipo: a.tipo, registros: a.registros.size, incidentes: [...a.incidentes].sort() }));
}

export { AppError };
