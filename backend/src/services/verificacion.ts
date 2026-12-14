import { invalido } from '../domain/errors';
import { exigir } from '../domain/rules';
import type { Usuario } from '../domain/types';
import type { Ctx, Item } from '../ports';
import { LIMITE_PLAN, iso, obtenerSolicitud } from './common';
import { cargarPlanAprobado, cargarReferencias, diferencias, hashDe, mismoAgregado, planPk, type TipoReferencia } from './rescate-comun';

/** Etapa 2: relee con consistencia fuerte y compara los campos de negocio contra la referencia aprobada. */
export async function verificarPlan(ctx: Ctx, planId: string, revision: number) {
  const { rev } = await cargarPlanAprobado(ctx, planId, revision);
  const planes = ctx.db.table('planes');
  const pk = planPk(planId);
  const recibos = new Map((await planes.query(pk, `REC#r${revision}#`)).map((r) => [r.registro as string, r]));
  const resultados: Record<string, number> = {};
  let aplicadas = 0;
  let correctas = 0;
  for (const a of rev.acciones as any[]) {
    const rec = recibos.get(a.id);
    let resultado: string;
    let dif: unknown = undefined;
    if (!rec) resultado = 'PENDIENTE';
    else if (rec.resultado === 'RESTAURADA' || rec.resultado === 'RECREADA' || rec.resultado === 'SIN_CAMBIOS') {
      aplicadas++;
      const actual = await obtenerSolicitud(ctx, a.id);
      const d = diferencias(a.objetivo, actual);
      const hashOk = hashDe(actual) === a.objetivo_hash;
      if (!actual || Object.keys(d).length || !hashOk) {
        resultado = 'DIFIERE';
        dif = d;
      } else {
        resultado = 'VERIFICADA';
        correctas++;
      }
    } else resultado = rec.resultado; // CONFLICTO / SIN_FUENTE
    resultados[resultado] = (resultados[resultado] ?? 0) + 1;
    await planes.put({ pk, sk: `VER#r${revision}#${a.id}`, registro: a.id, resultado, diferencias: dif, ts: iso(ctx) });
  }
  const total = (rev.acciones as any[]).length;
  const estado = correctas === total ? 'EXITO' : correctas > 0 ? 'PARCIAL' : 'FALLO';
  const exec = await planes.get(pk, `EXEC#r${revision}`);
  await planes.put({ ...(exec ?? { pk, sk: `EXEC#r${revision}` }), estado: 'VERIFICADO', verificado_en: iso(ctx), resultado: estado });
  const head = await planes.get(pk, 'HEAD');
  if (head) await planes.put({ ...head, estado });
  return { planId, revision, estado, resultados, aplicadas, correctas, total };
}

/** Etapa 3: reporte JSON en el bucket operativo. Si falla, queda PENDIENTE sin invalidar la recuperación. */
export async function guardarReporte(ctx: Ctx, planId: string, revision: number) {
  const { rev, aprobacion } = await cargarPlanAprobado(ctx, planId, revision);
  const planes = ctx.db.table('planes');
  const pk = planPk(planId);
  const filas = await planes.query(pk);
  const rec = new Map(filas.filter((f) => f.sk.startsWith(`REC#r${revision}#`)).map((f) => [f.registro, f]));
  const ver = new Map(filas.filter((f) => f.sk.startsWith(`VER#r${revision}#`)).map((f) => [f.registro, f]));
  const exec = filas.find((f) => f.sk === `EXEC#r${revision}`) as Item | undefined;
  const head = filas.find((f) => f.sk === 'HEAD') as Item;
  const detalle = (rev.acciones as any[]).map((a) => ({
    id: a.id,
    accion_planificada: a.accion,
    resultado: rec.get(a.id)?.resultado ?? 'SIN_EJECUTAR',
    verificacion: ver.get(a.id)?.resultado ?? 'SIN_VERIFICAR',
    motivo: rec.get(a.id)?.motivo ?? a.motivo,
    diferencias_con_referencia: ver.get(a.id)?.diferencias ?? {},
    fuente: a.fuente,
  }));
  const cuenta = (k: string) => detalle.filter((d) => d.resultado === k).length;
  const ini = exec?.iniciado_en ? Date.parse(exec.iniciado_en) : undefined;
  const fin = exec?.verificado_en ? Date.parse(exec.verificado_en) : Date.now();
  const reporte = {
    planId,
    revision,
    huella: rev.huella,
    incidenteId: rev.incidenteId,
    referencia: rev.referencia,
    aprobado_por: aprobacion.actor,
    aprobado_en: aprobacion.ts,
    resultado: head.estado,
    iniciado_en: exec?.iniciado_en,
    finalizado_en: exec?.verificado_en,
    duracion_ms: ini ? fin - ini : null,
    resumen: { restauradas: cuenta('RESTAURADA'), recreadas: cuenta('RECREADA'), sin_cambios: cuenta('SIN_CAMBIOS'), conflictos: cuenta('CONFLICTO'), sin_fuente: cuenta('SIN_FUENTE'), difiere: detalle.filter((d) => d.verificacion === 'DIFIERE').length },
    detalle,
  };
  try {
    const ref = await ctx.evidence.putJson('operativo', `reportes/${planId}-r${revision}.json`, reporte);
    await planes.put({ ...head, reporte: { estado: 'DISPONIBLE', ...ref }, estado: head.estado });
    return { reporte, ref };
  } catch {
    await planes.put({ ...head, reporte: { estado: 'PENDIENTE' } });
    return { reporte, ref: null };
  }
}

export async function obtenerReporte(ctx: Ctx, u: Usuario, planId: string) {
  exigir(u.rol, 'rescate');
  const head = await ctx.db.table('planes').get(planPk(planId), 'HEAD');
  if (!head?.reporte || head.reporte.estado !== 'DISPONIBLE') return null;
  return ctx.evidence.getJson('operativo', head.reporte);
}

/** Comprobar integridad (solo Santa): compara una selección contra una referencia explícita; no restaura nada. */
export async function comprobarIntegridad(ctx: Ctx, u: Usuario, body: any) {
  exigir(u.rol, 'modo');
  const tipo = body?.referencia as TipoReferencia;
  const ids: unknown = body?.ids;
  if (tipo !== 'CHECKPOINT' && tipo !== 'HISTORIAL_PREVIO') throw invalido('"referencia" debe ser CHECKPOINT o HISTORIAL_PREVIO.');
  if (!Array.isArray(ids) || !ids.length || ids.length > LIMITE_PLAN) throw invalido(`Selecciona entre 1 y ${LIMITE_PLAN} solicitudes.`);
  const refs = await cargarReferencias(ctx, tipo, ids as string[]);
  const items = [];
  for (const id of ids as string[]) {
    const r = refs.get(id)!;
    const actual = await obtenerSolicitud(ctx, id);
    const legit = (await ctx.db.table('historial').query(id)).filter((h) => h.autorizado === true && h.tipo === 'MODIFY').length;
    let estado: string;
    let dif = {};
    if (!r.objetivo) estado = 'FUENTE_FALTANTE';
    else if (!actual) estado = 'AUSENTE';
    else if (mismoAgregado(actual, r.objetivo) && hashDe(actual) === hashDe(r.objetivo)) estado = 'COINCIDE';
    else {
      estado = 'DIFIERE';
      dif = diferencias(r.objetivo, actual);
    }
    items.push({ id, estado, diferencias: dif, motivo: r.motivo, fuente: r.fuente, hash_esperado: hashDe(r.objetivo), hash_actual: hashDe(actual), cambios_legitimos_registrados: legit, nota: estado === 'DIFIERE' ? 'Pendiente de interpretación: una diferencia puede ser un cambio legítimo posterior.' : undefined });
  }
  const resumen = { coinciden: items.filter((i) => i.estado === 'COINCIDE').length, difieren: items.filter((i) => i.estado === 'DIFIERE').length, ausentes: items.filter((i) => i.estado === 'AUSENTE').length, fuente_faltante: items.filter((i) => i.estado === 'FUENTE_FALTANTE').length };
  const ts = iso(ctx);
  const res = { id: `INTEG#${ts}`, ts, referencia: tipo, resumen, items, comprobado_por: u.usuario };
  await ctx.db.table('planes').put({ pk: res.id, sk: 'A', ts, resumen, referencia: tipo, comprobado_por: u.usuario });
  try {
    await ctx.evidence.putJson('operativo', `integridad/${ts}.json`, res);
  } catch {
    /* el resultado queda en Planes; el archivo S3 es complementario */
  }
  return res;
}
