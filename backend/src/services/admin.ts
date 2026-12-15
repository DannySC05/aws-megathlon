import { AppError, conflicto, invalido, noEncontrado } from '../domain/errors';
import { hashContenido, hashEditable } from '../domain/hash';
import { exigir, versionEsperada } from '../domain/rules';
import { ESTADOS, type Solicitud, type Usuario } from '../domain/types';
import { CondFailed, type Ctx, type Item } from '../ports';
import { CHECK_NORMAL, escribir, gestionDe, iso, nuevaOperacion, obtenerSolicitud } from './common';
import { huellaPlan, planPk, revSk } from './rescate-comun';

export async function resumenLote(ctx: Ctx, u: Usuario) {
  exigir(u.rol, 'lote');
  const r = await ctx.db.table('configuracion').get('LOTE', 'RESUMEN');
  if (!r) return { cargado: false, validado: false };
  const val = await ctx.db.table('aprobaciones').get('LOTE#INICIAL', 'ACTUAL');
  return {
    cargado: true,
    validado: !!val,
    validado_por: val?.actor ?? null,
    validado_en: val?.ts ?? null,
    total: r.total,
    unidades: r.unidades,
    por_estado: r.por_estado,
    importado_en: r.importado_en,
    dataset: r.dataset,
    checkpoint: r.checkpoint,
    manifiesto: r.manifiesto,
    hash_csv_bytes: r.hash_csv_bytes,
    hash_contenido_tipado: r.hash_contenido_tipado,
  };
}

/** Santa valida el manifiesto: se recalculan conteos, hashes y cobertura de captura antes de autorizar el LOTE. */
export async function validarLote(ctx: Ctx, u: Usuario) {
  exigir(u.rol, 'lote');
  const r = await ctx.db.table('configuracion').get('LOTE', 'RESUMEN');
  if (!r) throw conflicto('Aún no se ha ejecutado la carga inicial.', 'SIN_CARGA');
  const ya = await ctx.db.table('aprobaciones').get('LOTE#INICIAL', 'ACTUAL');
  if (ya) return { validado: true, ya_validado: true, verificaciones: [] };

  const manifiesto = await ctx.evidence.getJson<{ claves: Record<string, { hash: string; editable: string }> }>('boveda', r.manifiesto);
  const filas = (await ctx.db.table('solicitudes').scan()) as Solicitud[];
  const hist = await ctx.db.table('historial').scan();
  const inserts = new Set(hist.filter((h) => h.tipo === 'INSERT' && h.estado_archivo === 'ARCHIVADO').map((h) => h.pk));
  const porEstado = Object.fromEntries(ESTADOS.map((e) => [e, 0]));
  let unidades = 0;
  for (const f of filas) {
    porEstado[f.payload.estado_entrega]++;
    unidades += f.payload.cantidad;
  }
  const claves = manifiesto?.claves ?? {};
  const distintos = filas.filter((f) => claves[f.id_solicitud]?.hash !== hashContenido(f)).length;
  const faltan = Object.keys(claves).filter((k) => !filas.some((f) => f.id_solicitud === k)).length;
  const sinCaptura = Object.keys(claves).filter((k) => !inserts.has(k)).length;
  const verificaciones = [
    { regla: 'Manifiesto disponible en la bóveda', ok: !!manifiesto },
    { regla: `Solicitudes = ${r.total}`, ok: filas.length === r.total },
    { regla: `Unidades de regalos = ${r.unidades}`, ok: unidades === r.unidades },
    { regla: 'Distribución por estado igual a la importada', ok: ESTADOS.every((e) => porEstado[e] === Number(r.por_estado?.[e] ?? -1)) }, // por clave: DynamoDB no conserva el orden de un mapa
    { regla: 'SHA-256 de cada fila igual al manifiesto', ok: !!manifiesto && distintos === 0 && faltan === 0, detalle: { distintos, faltan } },
    { regla: 'Captura habilitada: evidencia archivada de cada alta', ok: !!manifiesto && sinCaptura === 0, detalle: { sinCaptura } },
  ];
  if (verificaciones.some((v) => !v.ok)) throw new AppError(409, 'LOTE_NO_VERIFICADO', 'El lote no supera las verificaciones; no se autoriza.', verificaciones);
  const hashes = Object.fromEntries(Object.entries(claves).map(([k, v]) => [k, v.editable]));
  try {
    await ctx.db.table('aprobaciones').put(
      { pk: 'LOTE#INICIAL', sk: 'ACTUAL', tipo: 'LOTE', hashes, manifiesto: r.manifiesto, total: r.total, unidades: r.unidades, actor: u.usuario, ts: iso(ctx) },
      [{ kind: 'absent' }],
    );
  } catch (e) {
    if (!(e instanceof CondFailed)) throw e;
  }
  return { validado: true, ya_validado: false, verificaciones };
}

export async function cambiarModo(ctx: Ctx, u: Usuario, body: any) {
  exigir(u.rol, 'modo');
  const modo = body?.modo;
  if (modo !== 'NORMAL' && modo !== 'SEGURO') throw invalido('"modo" debe ser NORMAL o SEGURO.');
  const motivo = String(body?.motivo ?? '').trim();
  if (motivo.length < 5) throw invalido('Indica el motivo del cambio (mínimo 5 caracteres).');
  const rev = versionEsperada(body?.revision_esperada);
  if (modo === 'NORMAL') {
    const lote = await ctx.db.table('aprobaciones').get('LOTE#INICIAL', 'ACTUAL');
    if (!lote) throw conflicto('NORMAL exige que Santa valide primero el lote inicial.', 'LOTE_SIN_VALIDAR');
  }
  const nueva = { pk: 'MODO', sk: 'A', modo, revision: rev + 1, motivo, actor: u.usuario, ts: iso(ctx) };
  try {
    await ctx.db.transact([
      { t: 'configuracion', op: 'put', item: nueva, cond: rev === 0 ? [{ kind: 'absent' }] : [{ kind: 'eq', field: 'revision', value: rev }] },
      { t: 'configuracion', op: 'put', item: { ...nueva, sk: `EV#${String(nueva.revision).padStart(6, '0')}` }, cond: [{ kind: 'absent' }] },
    ]);
  } catch (e) {
    if (e instanceof CondFailed) throw conflicto('El modo cambió mientras decidías; recarga y repite.', 'CONFLICTO_REVISION');
    throw e;
  }
  return { modo, revision: nueva.revision, motivo, actor: u.usuario, ts: nueva.ts };
}

async function cargar(ctx: Ctx, id: string, body: any) {
  const s = await obtenerSolicitud(ctx, id);
  if (!s) throw noEncontrado();
  if (s.version !== versionEsperada(body?.version_esperada)) throw conflicto('La solicitud cambió; recarga antes de decidir.', 'CONFLICTO_VERSION');
  return s;
}

export async function decidir(ctx: Ctx, u: Usuario, id: string, body: any) {
  exigir(u.rol, 'decidir');
  const decision = body?.decision;
  if (decision !== 'APROBADA' && decision !== 'RECHAZADA') throw invalido('"decision" debe ser APROBADA o RECHAZADA.');
  const s = await cargar(ctx, id, body);
  const g = await gestionDe(ctx, s);
  if (g === 'APROBADA' || g === 'RECHAZADA') throw conflicto('Ya hay una decisión vigente; reábrela primero.', 'DECISION_VIGENTE');
  const ts = iso(ctx);
  const op = nuevaOperacion(ctx);
  const nueva: Solicitud = { ...s, gestion: { aprobacion: decision }, version: s.version + 1, actualizado_por: u.usuario, actualizado_en: ts, operacion_id: op };
  const reg = { tipo: 'SOLICITUD', decision, hash: hashEditable(nueva), version: nueva.version, actor: u.usuario, ts, operacion_id: op };
  await escribir(ctx, [
    CHECK_NORMAL,
    { t: 'solicitudes', op: 'put', item: nueva, cond: [{ kind: 'eq', field: 'version', value: s.version }] },
    { t: 'aprobaciones', op: 'put', item: { pk: `SOLICITUD#${id}`, sk: 'ACTUAL', ...reg } },
    { t: 'aprobaciones', op: 'put', item: { pk: `SOLICITUD#${id}`, sk: `H#${ts}#${op}`, ...reg } },
  ]);
  return nueva;
}

export async function reabrir(ctx: Ctx, u: Usuario, id: string, body: any) {
  exigir(u.rol, 'decidir');
  const s = await cargar(ctx, id, body);
  if (s.payload.estado_entrega !== 'Pendiente') throw conflicto('Solo se reabre mientras la entrega está Pendiente.', 'ESTADO_NO_PERMITIDO');
  const g = await gestionDe(ctx, s);
  if (g !== 'APROBADA' && g !== 'RECHAZADA') throw conflicto('No hay una decisión que reabrir.', 'SIN_DECISION');
  const ts = iso(ctx);
  const op = nuevaOperacion(ctx);
  const nueva: Solicitud = { ...s, gestion: { aprobacion: 'PENDIENTE' }, version: s.version + 1, actualizado_por: u.usuario, actualizado_en: ts, operacion_id: op };
  const reg = { tipo: 'SOLICITUD', decision: 'PENDIENTE', hash: hashEditable(nueva), version: nueva.version, actor: u.usuario, ts, operacion_id: op };
  await escribir(ctx, [
    CHECK_NORMAL,
    { t: 'solicitudes', op: 'put', item: nueva, cond: [{ kind: 'eq', field: 'version', value: s.version }] },
    { t: 'aprobaciones', op: 'put', item: { pk: `SOLICITUD#${id}`, sk: 'ACTUAL', ...reg } },
    { t: 'aprobaciones', op: 'put', item: { pk: `SOLICITUD#${id}`, sk: `H#${ts}#${op}`, ...reg } },
  ]);
  return nueva;
}

/** Eliminación autorizada: deja un tombstone en Aprobaciones en la misma transacción. */
export async function eliminar(ctx: Ctx, u: Usuario, id: string, body: any) {
  exigir(u.rol, 'eliminar');
  const motivo = String(body?.motivo ?? '').trim();
  if (motivo.length < 5) throw invalido('El motivo de eliminación es obligatorio (mínimo 5 caracteres).');
  const s = await cargar(ctx, id, body);
  if (s.payload.estado_entrega !== 'Pendiente') throw conflicto('Solo se elimina con entrega Pendiente.', 'ESTADO_NO_PERMITIDO');
  const g = await gestionDe(ctx, s);
  if (g === 'APROBADA') throw conflicto('Una solicitud APROBADA debe reabrirse antes de eliminarla.', 'DECISION_VIGENTE');
  await escribir(ctx, [
    CHECK_NORMAL,
    { t: 'aprobaciones', op: 'put', item: { pk: `ELIMINACION#${id}`, sk: 'A', tipo: 'TOMBSTONE', motivo, version: s.version, actor: u.usuario, ts: iso(ctx), operacion_id: nuevaOperacion(ctx) } },
    { t: 'solicitudes', op: 'delete', key: { pk: id, sk: 'A' }, cond: [{ kind: 'eq', field: 'version', value: s.version }] },
  ]);
  return { eliminada: id };
}

/** Santa aprueba la revisión EXACTA (revisión + huella) y se inicia el workflow con identidad determinista. */
export async function aprobarPlan(ctx: Ctx, u: Usuario, planId: string, body: any) {
  exigir(u.rol, 'rescate');
  const planes = ctx.db.table('planes');
  const head = await planes.get(planPk(planId), 'HEAD');
  if (!head) throw noEncontrado('No existe ese plan.');
  const revision = Number(body?.revision);
  if (revision !== head.revisionActual) throw conflicto('Esa no es la revisión vigente del plan.', 'REVISION_OBSOLETA');
  const rev = await planes.get(planPk(planId), revSk(revision));
  if (!rev) throw noEncontrado();
  const huella = huellaPlan(rev);
  if (body?.huella !== huella || rev.huella !== huella) throw conflicto('La huella enviada no coincide con la revisión almacenada.', 'HUELLA_INVALIDA');
  if (head.estado === 'EN_EJECUCION') throw conflicto('El rescate ya está en ejecución.', 'EN_EJECUCION');

  const aprob = ctx.db.table('aprobaciones');
  let item: Item = { pk: planPk(planId), sk: revSk(revision), tipo: 'PLAN', huella, revision, actor: u.usuario, ts: iso(ctx) };
  try {
    await aprob.put(item, [{ kind: 'absent' }]);
  } catch (e) {
    if (!(e instanceof CondFailed)) throw e;
    item = (await aprob.get(planPk(planId), revSk(revision)))!; // reintento: se reconcilia, no se duplica
  }
  const ejecucion = await ctx.workflow.start(`rescate-${planId}-r${revision}`, { planId, revision });
  await aprob.put({ ...item, ejecucion: { nombre: `rescate-${planId}-r${revision}`, ...ejecucion } });
  return { aprobada: true, revision, huella, aprobado_por: item.actor, ejecucion };
}
