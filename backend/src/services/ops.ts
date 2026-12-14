import { conflicto, invalido, noEncontrado, prohibido } from '../domain/errors';
import { exigir, siguienteEstado, validarNueva, validarParche, versionEsperada } from '../domain/rules';
import { ESTADOS, type Estado, type Solicitud, type Usuario } from '../domain/types';
import type { Ctx } from '../ports';
import { coordenadas } from '../data/geo';
import { CHECK_NORMAL, escribir, gestionDe, gestionEfectiva, iso, nuevaOperacion, obtenerSolicitud } from './common';

export interface FiltroLista {
  page?: number;
  pageSize?: number;
  q?: string;
  estado?: string;
  pais?: string;
  ciudad?: string;
  orden?: string;
}

async function todas(ctx: Ctx): Promise<Solicitud[]> {
  return (await ctx.db.table('solicitudes').scan()) as Solicitud[];
}

export async function listar(ctx: Ctx, u: Usuario, f: FiltroLista) {
  exigir(u.rol, 'consultar');
  const page = Math.max(1, Number(f.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(f.pageSize) || 25));
  const q = f.q?.trim().toLowerCase();
  let rows = await todas(ctx);
  if (f.estado) rows = rows.filter((r) => r.payload.estado_entrega === f.estado);
  if (f.pais) rows = rows.filter((r) => r.payload.pais === f.pais);
  if (f.ciudad) rows = rows.filter((r) => r.payload.ciudad === f.ciudad);
  if (q)
    rows = rows.filter((r) =>
      [r.id_solicitud, r.payload.nombre, r.payload.apellido, r.payload.ciudad, r.payload.pais, r.payload.regalo].some((v) => v.toLowerCase().includes(q)),
    );
  const [campo, dir] = (f.orden ?? 'id_solicitud:asc').split(':');
  const val = (r: Solicitud) => (campo === 'id_solicitud' ? r.id_solicitud : (r.payload as any)[campo as string] ?? '');
  rows.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (dir === 'desc' ? -1 : 1));
  const total = rows.length;
  const ap = await ctx.db.table('aprobaciones').scan();
  const lote = ap.find((i) => i.pk === 'LOTE#INICIAL' && i.sk === 'ACTUAL');
  const ind = new Map(ap.filter((i) => i.sk === 'ACTUAL' && i.pk.startsWith('SOLICITUD#')).map((i) => [i.pk.slice(10), i]));
  const items = rows.slice((page - 1) * pageSize, page * pageSize).map((r) => ({
    ...r,
    gestion_efectiva: gestionEfectiva(r, ind.get(r.id_solicitud), lote),
  }));
  return { items, total, page, pageSize };
}

export async function detalle(ctx: Ctx, u: Usuario, id: string) {
  exigir(u.rol, 'consultar');
  const s = await obtenerSolicitud(ctx, id);
  if (!s) throw noEncontrado(`No existe la solicitud ${id}.`);
  const historial = (await ctx.db.table('historial').query(id)).map((h) => ({
    id: h.sk,
    tipo: h.tipo,
    ts: h.ts,
    autorizado: h.autorizado,
    operacion_id: h.operacion_id,
    actor: h.actor,
    cambios: h.cambios,
  }));
  return { solicitud: s, gestion_efectiva: await gestionDe(ctx, s), historial: historial.reverse() };
}

export async function crear(ctx: Ctx, u: Usuario, body: unknown) {
  exigir(u.rol, 'registrar');
  const payload = validarNueva(body, iso(ctx).slice(0, 10));
  const id = `APP-${ctx.uuid()}`;
  const item: Solicitud = {
    pk: id,
    sk: 'A',
    id_solicitud: id,
    schemaVersion: 1,
    payload,
    gestion: { aprobacion: 'PENDIENTE' },
    version: 1,
    origen: 'APP',
    actualizado_por: u.usuario,
    actualizado_en: iso(ctx),
    operacion_id: nuevaOperacion(ctx),
  };
  await escribir(ctx, [CHECK_NORMAL, { t: 'solicitudes', op: 'put', item, cond: [{ kind: 'absent' }] }]);
  return item;
}

export async function editar(ctx: Ctx, u: Usuario, id: string, body: any) {
  exigir(u.rol, 'editar');
  const parche = validarParche(body);
  const ve = versionEsperada(body.version_esperada);
  const s = await obtenerSolicitud(ctx, id);
  if (!s) throw noEncontrado();
  if (s.version !== ve) throw conflicto('La solicitud cambió; recarga antes de editar.', 'CONFLICTO_VERSION');
  if (s.payload.estado_entrega !== 'Pendiente') throw conflicto('Solo se edita mientras la entrega está Pendiente.', 'ESTADO_NO_PERMITIDO');
  const g = await gestionDe(ctx, s);
  if (g === 'APROBADA' || g === 'RECHAZADA')
    throw conflicto('La solicitud tiene una decisión de Santa. Debe reabrirla antes de editar.', 'DECISION_VIGENTE');
  const nueva: Solicitud = {
    ...s,
    payload: { ...s.payload, ...parche },
    gestion: { aprobacion: 'PENDIENTE' }, // editar siempre exige aprobación individual
    version: s.version + 1,
    actualizado_por: u.usuario,
    actualizado_en: iso(ctx),
    operacion_id: nuevaOperacion(ctx),
  };
  await escribir(ctx, [CHECK_NORMAL, { t: 'solicitudes', op: 'put', item: nueva, cond: [{ kind: 'eq', field: 'version', value: s.version }] }]);
  return nueva;
}

export async function actualizarEntrega(ctx: Ctx, u: Usuario, id: string, body: any) {
  exigir(u.rol, 'entrega');
  const ve = versionEsperada(body?.version_esperada);
  const s = await obtenerSolicitud(ctx, id);
  if (!s) throw noEncontrado();
  if (s.version !== ve) throw conflicto('La solicitud cambió; recarga antes de continuar.', 'CONFLICTO_VERSION');
  const sig = siguienteEstado(s.payload.estado_entrega);
  if (!sig) throw conflicto('La entrega ya está en su estado final.', 'ESTADO_NO_PERMITIDO');
  if (body?.estado !== sig) throw invalido(`La transición válida desde "${s.payload.estado_entrega}" es "${sig}".`);
  const g = await gestionDe(ctx, s);
  if (g !== 'APROBADA' && g !== 'NO_REGISTRADA')
    throw conflicto(
      g === 'RECHAZADA' ? 'La solicitud fue rechazada por Santa.' : 'La solicitud necesita la aprobación individual de Santa antes de avanzar en logística.',
      'SIN_APROBACION',
    );
  const nueva: Solicitud = {
    ...s,
    payload: { ...s.payload, estado_entrega: sig as Estado },
    version: s.version + 1,
    actualizado_por: u.usuario,
    actualizado_en: iso(ctx),
    operacion_id: nuevaOperacion(ctx),
  };
  await escribir(ctx, [CHECK_NORMAL, { t: 'solicitudes', op: 'put', item: nueva, cond: [{ kind: 'eq', field: 'version', value: s.version }] }]);
  return nueva;
}

export async function modoActual(ctx: Ctx, u: Usuario) {
  exigir(u.rol, 'consultar');
  const m = await ctx.db.table('configuracion').get('MODO', 'A');
  return m ? { modo: m.modo, revision: m.revision, motivo: m.motivo, actor: m.actor, ts: m.ts } : { modo: 'SEGURO', revision: 0, motivo: 'Sin configuración (se asume SEGURO)', actor: null, ts: null };
}

/** Indicadores operativos (los tres roles). Datos reales calculados sobre la tabla Solicitudes. */
export async function dashboardOperacion(ctx: Ctx, u: Usuario, f: { pais?: string; estado?: string }) {
  exigir(u.rol, 'consultar');
  const todo = await todas(ctx);
  const porPais = new Map<string, { solicitudes: number; unidades: number }>();
  for (const r of todo) {
    const p = porPais.get(r.payload.pais) ?? { solicitudes: 0, unidades: 0 };
    p.solicitudes++;
    p.unidades += r.payload.cantidad;
    porPais.set(r.payload.pais, p);
  }
  let rows = todo;
  if (f.pais) rows = rows.filter((r) => r.payload.pais === f.pais);
  const porEstado = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<Estado, number>;
  const unidadesPorEstado = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<Estado, number>;
  for (const r of rows) {
    porEstado[r.payload.estado_entrega]++;
    unidadesPorEstado[r.payload.estado_entrega] += r.payload.cantidad;
  }
  const filtrado = f.estado ? rows.filter((r) => r.payload.estado_entrega === f.estado) : rows;
  const total = filtrado.length;
  const unidades = filtrado.reduce((a, r) => a + r.payload.cantidad, 0);
  const evolucion = new Map<string, number>();
  for (const r of rows) evolucion.set(r.payload.fecha_solicitud, (evolucion.get(r.payload.fecha_solicitud) ?? 0) + 1);
  return {
    observado_en: iso(ctx),
    total,
    unidades,
    por_estado: porEstado,
    unidades_por_estado: unidadesPorEstado,
    entregado_pct: rows.length ? Math.round((1000 * porEstado.Entregado) / rows.length) / 10 : 0,
    por_pais: [...porPais.entries()].map(([pais, v]) => ({ pais, ...v })).sort((a, b) => b.solicitudes - a.solicitudes),
    evolucion: [...evolucion.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([fecha, solicitudes]) => ({ fecha, solicitudes })),
  };
}

export async function mapaResumen(ctx: Ctx, u: Usuario, f: { estado?: string }) {
  exigir(u.rol, 'consultar');
  const rows = await todas(ctx);
  const m = new Map<string, any>();
  const sinUbicacion = new Map<string, number>();
  for (const r of rows) {
    const { pais, ciudad, estado_entrega, cantidad } = r.payload;
    const c = coordenadas(pais, ciudad);
    if (!c) {
      sinUbicacion.set(`${pais}|${ciudad}`, (sinUbicacion.get(`${pais}|${ciudad}`) ?? 0) + 1);
      continue;
    }
    const e = m.get(`${pais}|${ciudad}`) ?? { pais, ciudad, ...c, solicitudes: 0, unidades: 0, por_estado: Object.fromEntries(ESTADOS.map((x) => [x, 0])) };
    e.por_estado[estado_entrega]++;
    if (!f.estado || f.estado === estado_entrega) {
      e.solicitudes++;
      e.unidades += cantidad;
    }
    m.set(`${pais}|${ciudad}`, e);
  }
  return {
    ubicacion: 'Centro urbano aproximado de la ciudad; no es ubicación GPS del destinatario.',
    ciudades: [...m.values()].filter((c) => c.solicitudes > 0),
    sin_ubicacion: [...sinUbicacion.entries()].map(([k, solicitudes]) => ({ ciudad: k.replace('|', ', '), solicitudes })),
  };
}

export function exigirSanta(u: Usuario) {
  if (u.rol !== 'SANTA') throw prohibido('Solo Santa puede realizar esta acción.');
}
