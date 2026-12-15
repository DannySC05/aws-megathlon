import { conflicto, invalido, noEncontrado, prohibido } from '../domain/errors';
import { exigir, siguienteEstado, validarNueva, validarParche, versionEsperada } from '../domain/rules';
import { ESTADOS, type Estado, type Solicitud, type Usuario } from '../domain/types';
import { CondFailed, type Ctx, type TxOp } from '../ports';
import { catalogoUbicaciones, centroPais, claveUbicacion, coordenadas, normalizar, type Aprendidas } from '../data/geo';
import { CHECK_NORMAL, escribir, gestionDe, gestionEfectiva, iso, nuevaOperacion, obtenerSolicitud } from './common';

export interface FiltroLista {
  page?: number;
  pageSize?: number;
  q?: string;
  estado?: string;
  pais?: string;
  ciudad?: string;
  aprobacion?: string;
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
  const ap = await ctx.db.table('aprobaciones').scan();
  const lote = ap.find((i) => i.pk === 'LOTE#INICIAL' && i.sk === 'ACTUAL');
  const ind = new Map(ap.filter((i) => i.sk === 'ACTUAL' && i.pk.startsWith('SOLICITUD#')).map((i) => [i.pk.slice(10), i]));
  const gestion = new Map(rows.map((r) => [r.id_solicitud, gestionEfectiva(r, ind.get(r.id_solicitud), lote)]));
  if (f.aprobacion) rows = rows.filter((r) => gestion.get(r.id_solicitud) === f.aprobacion);
  const [campo, dir] = (f.orden ?? 'id_solicitud:asc').split(':');
  const val = (r: Solicitud) => (campo === 'id_solicitud' ? r.id_solicitud : (r.payload as any)[campo as string] ?? '');
  rows.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (dir === 'desc' ? -1 : 1));
  const total = rows.length;
  const items = rows.slice((page - 1) * pageSize, page * pageSize).map((r) => ({ ...r, gestion_efectiva: gestion.get(r.id_solicitud) }));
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


/** Ubicaciones marcadas en el mapa para ciudades fuera del catálogo (Configuración: UBICACION / <pais|ciudad>). */
export async function ubicacionesAprendidas(ctx: Ctx): Promise<Aprendidas> {
  const filas = await ctx.db.table('configuracion').query('UBICACION');
  return new Map(filas.map((f) => [f.sk, { lat: Number(f.lat), lon: Number(f.lon) }]));
}

/**
 * Comprueba que la solicitud podrá dibujarse en el mapa y, si el usuario marcó la ciudad, devuelve la operación
 * que guarda esa ubicación (en la misma transacción que el alta o la edición).
 */
async function opUbicacion(ctx: Ctx, u: Usuario, pais: string, ciudad: string, ubicacion: unknown): Promise<TxOp[]> {
  if (ubicacion !== undefined && ubicacion !== null) {
    const { lat, lon } = (ubicacion ?? {}) as { lat?: unknown; lon?: unknown };
    if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
      throw invalido('"ubicacion" debe tener lat (-90..90) y lon (-180..180).');
    return [{ t: 'configuracion', op: 'put', item: { pk: 'UBICACION', sk: claveUbicacion(pais, ciudad), pais, ciudad, lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4, actor: u.usuario, ts: iso(ctx) } }];
  }
  if (!coordenadas(pais, ciudad, await ubicacionesAprendidas(ctx)))
    throw invalido(`No se conoce la ubicación de "${ciudad}, ${pais}". Marca la ciudad en el mapa del formulario para que aparezca en el mapa mundial.`);
  return [];
}

/** Fecha "de hoy" en la zona del taller (no en UTC: a las 20:00 en Ecuador UTC ya es el día siguiente). */
export function hoyLocal(ctx: Ctx): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: process.env.ZONA_HORARIA || 'America/Guayaquil' }).format(ctx.now());
}

/**
 * Registra una solicitud con un ID legible y secuencial (APP-0001, APP-0002…), distinto de los NAV-#### del CSV.
 * El contador vive en Configuración (CONTADOR/APP) y se incrementa en la MISMA transacción que el alta,
 * con condición sobre el valor leído: dos altas simultáneas nunca obtienen el mismo número.
 */
export async function crear(ctx: Ctx, u: Usuario, body: unknown) {
  exigir(u.rol, 'registrar');
  const payload = validarNueva(body, hoyLocal(ctx));
  const ubic = await opUbicacion(ctx, u, payload.pais, payload.ciudad, (body as any)?.ubicacion);
  const cfg = ctx.db.table('configuracion');
  for (let intento = 0; intento < 5; intento++) {
    const cont = await cfg.get('CONTADOR', 'APP');
    const n = (Number(cont?.valor) || 0) + 1;
    const id = `APP-${String(n).padStart(4, '0')}`;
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
    try {
      await ctx.db.transact([
        CHECK_NORMAL,
        { t: 'configuracion', op: 'put', item: { pk: 'CONTADOR', sk: 'APP', valor: n }, cond: cont ? [{ kind: 'eq', field: 'valor', value: cont.valor }] : [{ kind: 'absent' }] },
        { t: 'solicitudes', op: 'put', item, cond: [{ kind: 'absent' }] },
        ...ubic,
      ]);
      return item;
    } catch (e) {
      if (!(e instanceof CondFailed)) throw e;
      const modo = await cfg.get('MODO', 'A');
      if (modo?.modo !== 'NORMAL') await escribir(ctx, [CHECK_NORMAL]); // lanza el 423 de modo SEGURO
      // otro alta tomó el número: se reintenta con el siguiente
    }
  }
  throw conflicto('Muchas altas simultáneas; inténtalo de nuevo.', 'CONTADOR_OCUPADO');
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
  const ubic = parche.pais !== undefined || parche.ciudad !== undefined || body.ubicacion ? await opUbicacion(ctx, u, String(parche.pais ?? s.payload.pais), String(parche.ciudad ?? s.payload.ciudad), body.ubicacion) : [];
  const nueva: Solicitud = {
    ...s,
    payload: { ...s.payload, ...parche },
    gestion: { aprobacion: 'PENDIENTE' }, // editar siempre exige aprobación individual
    version: s.version + 1,
    actualizado_por: u.usuario,
    actualizado_en: iso(ctx),
    operacion_id: nuevaOperacion(ctx),
  };
  await escribir(ctx, [CHECK_NORMAL, { t: 'solicitudes', op: 'put', item: nueva, cond: [{ kind: 'eq', field: 'version', value: s.version }] }, ...ubic]);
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

export async function mapaResumen(ctx: Ctx, u: Usuario, f: { estado?: string; pais?: string }) {
  exigir(u.rol, 'consultar');
  const rows = (await todas(ctx)).filter((r) => !f.pais || r.payload.pais === f.pais);
  const aprendidas = await ubicacionesAprendidas(ctx);
  const m = new Map<string, any>();
  const sinUbicacion = new Map<string, number>();
  for (const r of rows) {
    const { pais, ciudad, estado_entrega, cantidad } = r.payload;
    const c = coordenadas(pais, ciudad, aprendidas);
    if (!c) {
      sinUbicacion.set(`${pais}|${ciudad}`, (sinUbicacion.get(`${pais}|${ciudad}`) ?? 0) + 1);
      continue;
    }
    const clave = `${normalizar(pais)}|${normalizar(ciudad)}`; // "Bogotá" y "Bogota" son la misma ciudad
    const e = m.get(clave) ?? { pais, ciudad, ...c, solicitudes: 0, unidades: 0, por_estado: Object.fromEntries(ESTADOS.map((x) => [x, 0])) };
    e.por_estado[estado_entrega]++;
    if (!f.estado || f.estado === estado_entrega) {
      e.solicitudes++;
      e.unidades += cantidad;
    }
    m.set(clave, e);
  }
  return {
    ubicacion: 'Centro urbano aproximado de la ciudad (o del país si la ciudad no está en el catálogo); no es ubicación GPS del destinatario.',
    ciudades: [...m.values()].filter((c) => c.solicitudes > 0),
    sin_ubicacion: [...sinUbicacion.entries()].map(([k, solicitudes]) => ({ ciudad: k.replace('|', ', '), solicitudes })),
  };
}

export function exigirSanta(u: Usuario) {
  if (u.rol !== 'SANTA') throw prohibido('Solo Santa puede realizar esta acción.');
}

/** Países y ciudades con coordenadas conocidas (sugerencias del formulario) más los que ya existen en los datos. */
export async function ubicaciones(ctx: Ctx, u: Usuario) {
  exigir(u.rol, 'consultar');
  const cat = catalogoUbicaciones();
  const por = new Map(cat.map((x) => [x.pais, new Set(x.ciudades)]));
  for (const r of await todas(ctx)) (por.get(r.payload.pais) ?? por.set(r.payload.pais, new Set()).get(r.payload.pais)!).add(r.payload.ciudad);
  const aprendidas = await ubicacionesAprendidas(ctx);
  const filas = await ctx.db.table('configuracion').query('UBICACION');
  for (const f of filas) (por.get(f.pais) ?? por.set(f.pais, new Set()).get(f.pais)!).add(f.ciudad);
  // precision: 'ciudad' = coordenadas propias; 'pais' = se dibuja en el centro del país; null = falta marcarla en el mapa
  return [...por.entries()]
    .map(([pais, cs]) => {
      const c = centroPais(pais);
      return { pais, centro: c ? { lat: c.lat, lon: c.lon } : null, ciudades: [...cs].sort().map((ciudad) => ({ ciudad, precision: coordenadas(pais, ciudad, aprendidas)?.precision ?? null })) };
    })
    .sort((a, b) => a.pais.localeCompare(b.pais));
}
