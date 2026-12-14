import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { autenticar, USUARIOS_DEV } from '../auth';
import { conectarStreamLocal, construirContexto } from '../context';
import { AppError } from '../domain/errors';
import { buscarRuta, cuerpoError, PREFIJO } from '../router';
import { importarDataset } from '../services/importacion';
import { MemoryDb } from '../adapters/memory-db';

/**
 * Servidor de desarrollo (APP_ENV=local). Usa exactamente el mismo router y servicios que las Lambdas.
 * Las rutas /dev/* simulan al Grinch escribiendo DIRECTO en la tabla, sin pasar por la API.
 */
process.env.APP_ENV ??= 'local';
const ctx = construirContexto();
if (ctx.cfg.entorno !== 'local') throw new Error('El servidor local solo funciona con APP_ENV=local.');
const stream = conectarStreamLocal(ctx);
const PUERTO = Number(process.env.PORT ?? 8787);

async function arrancar() {
  const csv = process.env.CSV_PATH ?? join(process.cwd(), '..', 'datos', 'dataset_navidad_2026.csv');
  if (!(await ctx.db.table('configuracion').get('LOTE', 'RESUMEN')) && existsSync(csv)) {
    const r = await importarDataset(ctx, readFileSync(csv));
    await stream.drenar();
    console.log(r.ok ? `Carga inicial: ${(r as any).resumen?.total} solicitudes (modo SEGURO hasta que Santa valide el lote).` : r.errores);
  }
}

async function leerCuerpo(req: import('node:http').IncomingMessage) {
  const partes: Buffer[] = [];
  for await (const p of req) partes.push(p as Buffer);
  const t = Buffer.concat(partes).toString();
  if (!t) return {};
  try {
    return JSON.parse(t);
  } catch {
    throw new AppError(400, 'JSON_INVALIDO', 'El cuerpo no es JSON válido.');
  }
}

async function sabotaje(body: any) {
  const t = ctx.db.table('solicitudes');
  const { accion, ids = [], campo = 'regalo', valor = 'CARBON' } = body;
  for (const id of ids as string[]) {
    const s = await t.get(id, 'A');
    if (accion === 'eliminar') await t.delete(id, 'A');
    else if (accion === 'modificar' && s) await t.put({ ...s, payload: { ...s.payload, [campo]: valor } }); // sin version ni operacion_id
    else if (accion === 'recrear') await t.put({ pk: id, sk: 'A', id_solicitud: id, schemaVersion: 1, payload: { nombre: 'GRINCH', apellido: 'X', edad: 1, pais: 'Ecuador', ciudad: 'Quito', regalo: 'Nada', cantidad: 1, fecha_solicitud: '2026-12-14', estado_entrega: 'Pendiente' }, gestion: { aprobacion: 'PENDIENTE' }, version: 1, origen: 'APP', actualizado_por: 'grinch', actualizado_en: new Date().toISOString(), operacion_id: 'DIRECTO' });
  }
  await stream.drenar();
  return { aplicado: accion, ids };
}

createServer(async (req, res) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'content-type': 'application/json' };
  if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (url.pathname === `${PREFIJO}/dev/usuarios`) return void res.writeHead(200, cors).end(JSON.stringify(Object.values(USUARIOS_DEV)));
    const u = autenticar({ entorno: 'local', authorization: req.headers.authorization });
    const body = await leerCuerpo(req);
    if (url.pathname === `${PREFIJO}/dev/sabotaje` && req.method === 'POST') {
      if (u.rol !== 'SANTA') throw new AppError(403, 'PROHIBIDO', 'Solo en demo, con la sesión de Santa.');
      return void res.writeHead(200, cors).end(JSON.stringify(await sabotaje(body)));
    }
    const m = buscarRuta(req.method ?? 'GET', url.pathname);
    if (!m) throw new AppError(404, 'RUTA_NO_ENCONTRADA', 'Ruta no encontrada.');
    const out = await m.ruta.handler(ctx, u, { params: m.params, query: Object.fromEntries(url.searchParams), body });
    res.writeHead(200, cors).end(JSON.stringify(out ?? null));
  } catch (e) {
    const { status, body } = cuerpoError(e);
    res.writeHead(status, cors).end(JSON.stringify(body));
  }
}).listen(PUERTO, () => console.log(`API local (DEV) en http://localhost:${PUERTO}${PREFIJO}  ·  usuarios: santa / supervisor / operador (Authorization: Bearer dev:<usuario>)`));

arrancar().catch((e) => console.error(e));
void MemoryDb;
