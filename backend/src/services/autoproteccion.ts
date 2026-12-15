import { conflicto, invalido } from '../domain/errors';
import { exigir } from '../domain/rules';
import type { Usuario } from '../domain/types';
import type { Ctx, Item } from '../ports';
import { iso, LIMITE_PLAN, obtenerSolicitud } from './common';
import { aprobarPlan } from './admin';
import { crearPlan } from './planes';

/**
 * Autoprotección parametrizable por Santa (Configuración: AUTOPROTECCION / A).
 *  - contener:  al detectar un incidente ALTA el escudo activa solo el modo SEGURO.
 *  - recuperar: al detectar eliminaciones sin autorización (una o muchas) el escudo prepara, aprueba y ejecuta el rescate sin esperar a Santa.
 * Por defecto: contener = sí, recuperar = no (Santa decide cuándo delegar la recuperación).
 */
export interface Autoproteccion {
  contener: boolean;
  recuperar: boolean;
  /** Umbral y ventana de la regla de borrado masivo; null = valor del despliegue. */
  umbral: number | null;
  ventana: number | null;
  revision: number;
  actor: string | null;
  ts: string | null;
}

const SISTEMA: Usuario = { sub: 'ESCUDO', usuario: 'ESCUDO', rol: 'SANTA' };

export async function leerAuto(ctx: Ctx): Promise<Autoproteccion> {
  const c = await ctx.db.table('configuracion').get('AUTOPROTECCION', 'A');
  return { contener: c ? c.contener !== false : true, recuperar: c ? c.recuperar === true : false, umbral: c?.umbral ? Number(c.umbral) : null, ventana: c?.ventana ? Number(c.ventana) : null, revision: Number(c?.revision) || 0, actor: c?.actor ?? null, ts: c?.ts ?? null };
}

export async function cambiarAuto(ctx: Ctx, u: Usuario, body: any) {
  exigir(u.rol, 'modo');
  const actual = await leerAuto(ctx);
  const nuevo = {
    contener: typeof body?.contener === 'boolean' ? body.contener : actual.contener,
    recuperar: typeof body?.recuperar === 'boolean' ? body.recuperar : actual.recuperar,
  };
  const num = (v: unknown, campo: string, min: number, max: number, previo: number | null) => {
    if (v === undefined) return previo;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw invalido(`"${campo}" debe ser un entero entre ${min} y ${max}.`);
    return v;
  };
  const umbral = num(body?.umbral, 'umbral', 1, 100, actual.umbral);
  const ventana = num(body?.ventana, 'ventana', 5, 600, actual.ventana);
  if (typeof body?.contener !== 'boolean' && typeof body?.recuperar !== 'boolean' && body?.umbral === undefined && body?.ventana === undefined) throw invalido('Indica "contener", "recuperar", "umbral" y/o "ventana".');
  if (Number(body?.revision_esperada ?? actual.revision) !== actual.revision) throw conflicto('La configuración cambió mientras decidías; recarga y repite.', 'CONFLICTO_REVISION');
  const item = { pk: 'AUTOPROTECCION', sk: 'A', ...nuevo, ...(umbral ? { umbral } : {}), ...(ventana ? { ventana } : {}), revision: actual.revision + 1, actor: u.usuario, ts: iso(ctx) };
  await ctx.db.table('configuracion').put({ ...item }, undefined);
  await ctx.db.table('configuracion').put({ ...item, sk: `EV#${String(item.revision).padStart(6, '0')}` }, [{ kind: 'absent' }]);
  return { contener: item.contener, recuperar: item.recuperar, umbral, ventana, revision: item.revision, actor: item.actor, ts: item.ts };
}

export type ResultadoContencion = 'ACTIVADA' | 'YA_SEGURO' | 'DESACTIVADA' | 'ERROR';

/** Contención: pasa a modo SEGURO (solo bloquea las escrituras de la aplicación). Nunca lanza. */
export async function contener(ctx: Ctx, inc: Item): Promise<ResultadoContencion> {
  try {
    const cfg = await leerAuto(ctx);
    if (!cfg.contener) return 'DESACTIVADA';
    const t = ctx.db.table('configuracion');
    const actual = await t.get('MODO', 'A');
    if (actual?.modo !== 'NORMAL') return 'YA_SEGURO';
    const rev = Number(actual.revision) || 0;
    const nueva = { pk: 'MODO', sk: 'A', modo: 'SEGURO', revision: rev + 1, motivo: `Contención automática del escudo: ${inc.pk} (${inc.criticidad}).`, actor: 'ESCUDO', ts: iso(ctx) };
    await ctx.db.transact([
      { t: 'configuracion', op: 'put', item: nueva, cond: [{ kind: 'eq', field: 'revision', value: rev }] },
      { t: 'configuracion', op: 'put', item: { ...nueva, sk: `EV#${String(nueva.revision).padStart(6, '0')}` }, cond: [{ kind: 'absent' }] },
    ]);
    return 'ACTIVADA';
  } catch (e) {
    console.error('Contención automática fallida', e);
    return 'ERROR';
  }
}

async function avisar(ctx: Ctx, asunto: string, lineas: string[]) {
  if (!ctx.notificador) return;
  const url = process.env.APP_URL;
  try {
    await ctx.notificador.publicar({ asunto, criticidad: 'ALTA', mensaje: ['NORTH POLE · Delivery Center — Escudo automático', '', ...lineas, ...(url ? ['', url] : []), '', '— Aviso automático enviado por Amazon SNS. No responder a este correo.'].join('\n') });
  } catch (e) {
    console.error('No se pudo enviar el aviso de recuperación automática', e);
  }
}

/**
 * Recuperación automática de filas eliminadas sin autorización: prepara un plan con la versión previa del historial protegido,
 * lo aprueba en nombre del escudo (queda registrado como ESCUDO) y lanza el mismo workflow de rescate. Nunca lanza.
 */
export async function autoRecuperar(ctx: Ctx, ids: string[]): Promise<{ plan: string; registros: number } | null> {
  try {
    const cfg = await leerAuto(ctx);
    if (!cfg.recuperar || !ids.length) return null;
    const faltan: string[] = [];
    for (const id of [...new Set(ids)]) if (!(await obtenerSolicitud(ctx, id))) faltan.push(id);
    if (!faltan.length) return null;
    const ids150 = faltan.slice(0, LIMITE_PLAN);
    const incs = (await ctx.db.table('incidentes').scan()).filter((i) => i.sk === 'A' && String(i.pk).startsWith('INC-DEL-') && (i.afectados as string[]).some((a) => ids150.includes(a)));
    incs.sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
    const plan = await crearPlan(ctx, SISTEMA, { referencia: 'HISTORIAL_PREVIO', ids: ids150, ...(incs[0] ? { incidenteId: incs[0].pk } : {}) });
    const acciones = plan.acciones as any[];
    const accionables = acciones.filter((a) => a.accion === 'RESTAURAR' || a.accion === 'RECREAR').length;
    if (!accionables) {
      await avisar(ctx, `[AUTO] North Pole: ${plan.id} requiere tu revisión`, [`El escudo preparó ${plan.id} pero ninguno de los ${acciones.length} registros se puede recrear de forma segura (sin fuente o con cambios posteriores).`, 'Revísalo en Centro de seguridad → Recuperación.']);
      return null;
    }
    await aprobarPlan(ctx, SISTEMA, plan.id, { revision: plan.revision, huella: plan.huella });
    await avisar(ctx, `[AUTO] North Pole: recuperación automática ${plan.id}`, [
      'El escudo detectó eliminaciones sin autorización y lanzó la recuperación SIN esperar aprobación (autorecuperación activada por Santa).',
      '',
      `Plan:       ${plan.id}`,
      `Registros:  ${accionables} a recrear de ${acciones.length} → ${ids150.slice(0, 15).join(', ')}${ids150.length > 15 ? ', …' : ''}`,
      'Fuente:     versión previa guardada en la bóveda protegida (historial).',
      '',
      'Qué hacer: revisa el reporte en Centro de seguridad → Recuperación. Si todo está bien, vuelve al modo NORMAL.',
    ]);
    return { plan: plan.id, registros: accionables };
  } catch (e) {
    console.error('Recuperación automática fallida', e);
    return null;
  }
}
