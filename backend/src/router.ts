import { AppError } from './domain/errors';
import type { Usuario } from './domain/types';
import type { Ctx } from './ports';
import { matrizPermisos } from './domain/rules';
import * as admin from './services/admin';
import * as auto from './services/autoproteccion';
import * as ops from './services/ops';
import * as planes from './services/planes';
import * as verif from './services/verificacion';

export type Grupo = 'operaciones' | 'planes' | 'administracion' | 'verificacion';

export interface Req {
  params: Record<string, string>;
  query: Record<string, string>;
  body: any;
}
export interface Ruta {
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  ruta: string;
  grupo: Grupo;
  resumen: string;
  roles: string;
  handler: (ctx: Ctx, u: Usuario, r: Req) => Promise<unknown>;
}

const TODOS = 'SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR';

export const RUTAS: Ruta[] = [
  { metodo: 'GET', ruta: '/me', grupo: 'operaciones', resumen: 'Usuario y rol autenticados', roles: TODOS, handler: async (_c, u) => u },
  { metodo: 'GET', ruta: '/permisos', grupo: 'operaciones', resumen: 'Matriz de roles y permisos', roles: TODOS, handler: async () => matrizPermisos() },
  { metodo: 'GET', ruta: '/solicitudes', grupo: 'operaciones', resumen: 'Listar solicitudes (filtros, orden y paginación)', roles: TODOS, handler: (c, u, r) => ops.listar(c, u, r.query as any) },
  { metodo: 'GET', ruta: '/solicitudes/:id', grupo: 'operaciones', resumen: 'Detalle con todos los campos e historial', roles: TODOS, handler: (c, u, r) => ops.detalle(c, u, r.params.id) },
  { metodo: 'POST', ruta: '/solicitudes', grupo: 'operaciones', resumen: 'Registrar una solicitud (entrega Pendiente, aprobación PENDIENTE)', roles: TODOS, handler: (c, u, r) => ops.crear(c, u, r.body) },
  { metodo: 'PATCH', ruta: '/solicitudes/:id', grupo: 'operaciones', resumen: 'Editar campos permitidos (solo entrega Pendiente)', roles: 'SANTA, ELFO_SUPERVISOR', handler: (c, u, r) => ops.editar(c, u, r.params.id, r.body) },
  { metodo: 'POST', ruta: '/solicitudes/:id/entrega', grupo: 'operaciones', resumen: 'Avanzar la preparación/entrega al siguiente estado', roles: 'SANTA, ELFO_SUPERVISOR', handler: (c, u, r) => ops.actualizarEntrega(c, u, r.params.id, r.body) },
  { metodo: 'GET', ruta: '/modo', grupo: 'operaciones', resumen: 'Modo actual de la aplicación (NORMAL/SEGURO)', roles: TODOS, handler: (c, u) => ops.modoActual(c, u) },
  { metodo: 'GET', ruta: '/dashboard/operacion', grupo: 'operaciones', resumen: 'Indicadores operativos con fecha de observación', roles: TODOS, handler: (c, u, r) => ops.dashboardOperacion(c, u, r.query) },
  { metodo: 'GET', ruta: '/ubicaciones', grupo: 'operaciones', resumen: 'Países y ciudades conocidas (sugerencias y ubicación en el mapa)', roles: TODOS, handler: (c, u) => ops.ubicaciones(c, u) },
  { metodo: 'GET', ruta: '/mapa/resumen', grupo: 'operaciones', resumen: 'Ciudades agrupadas con solicitudes y unidades', roles: TODOS, handler: (c, u, r) => ops.mapaResumen(c, u, r.query) },

  { metodo: 'GET', ruta: '/lote/resumen', grupo: 'administracion', resumen: 'Resumen de la carga inicial y su validación', roles: 'SANTA', handler: (c, u) => admin.resumenLote(c, u) },
  { metodo: 'POST', ruta: '/lote/validar', grupo: 'administracion', resumen: 'Validar el lote inicial (autorización LOTE)', roles: 'SANTA', handler: (c, u) => admin.validarLote(c, u) },
  { metodo: 'PUT', ruta: '/modo', grupo: 'administracion', resumen: 'Activar/desactivar modo seguro', roles: 'SANTA', handler: (c, u, r) => admin.cambiarModo(c, u, r.body) },
  { metodo: 'PUT', ruta: '/autoproteccion', grupo: 'administracion', resumen: 'Activar/desactivar la contención y la recuperación automáticas del escudo', roles: 'SANTA', handler: (c, u, r) => auto.cambiarAuto(c, u, r.body) },
  { metodo: 'POST', ruta: '/solicitudes/:id/decision', grupo: 'administracion', resumen: 'Aprobar o rechazar una solicitud', roles: 'SANTA', handler: (c, u, r) => admin.decidir(c, u, r.params.id, r.body) },
  { metodo: 'POST', ruta: '/solicitudes/:id/reabrir', grupo: 'administracion', resumen: 'Reabrir una decisión (solo entrega Pendiente)', roles: 'SANTA', handler: (c, u, r) => admin.reabrir(c, u, r.params.id, r.body) },
  { metodo: 'DELETE', ruta: '/solicitudes/:id', grupo: 'administracion', resumen: 'Eliminar con motivo (tombstone)', roles: 'SANTA', handler: (c, u, r) => admin.eliminar(c, u, r.params.id, r.body) },
  { metodo: 'POST', ruta: '/planes/:id/aprobar', grupo: 'administracion', resumen: 'Aprobar la revisión exacta de un plan e iniciar el rescate', roles: 'SANTA', handler: (c, u, r) => admin.aprobarPlan(c, u, r.params.id, r.body) },

  { metodo: 'GET', ruta: '/incidentes', grupo: 'planes', resumen: 'Listar incidentes con criticidad', roles: 'SANTA', handler: (c, u) => planes.listarIncidentes(c, u) },
  { metodo: 'GET', ruta: '/incidentes/:id', grupo: 'planes', resumen: 'Detalle de un incidente', roles: 'SANTA', handler: (c, u, r) => planes.obtenerIncidente(c, u, r.params.id) },
  { metodo: 'POST', ruta: '/incidentes', grupo: 'planes', resumen: 'Reportar un incidente manualmente', roles: 'SANTA', handler: (c, u, r) => planes.reportarIncidente(c, u, r.body) },
  { metodo: 'GET', ruta: '/referencias', grupo: 'planes', resumen: 'Referencias de recuperación disponibles', roles: 'SANTA', handler: (c, u) => planes.referencias(c, u) },
  { metodo: 'POST', ruta: '/planes', grupo: 'planes', resumen: 'Preparar un plan de rescate (no modifica datos)', roles: 'SANTA', handler: (c, u, r) => planes.crearPlan(c, u, r.body) },
  { metodo: 'GET', ruta: '/planes', grupo: 'planes', resumen: 'Listar planes', roles: 'SANTA', handler: (c, u) => planes.listarPlanes(c, u) },
  { metodo: 'GET', ruta: '/planes/:id', grupo: 'planes', resumen: 'Plan, comparación, recibos y verificación', roles: 'SANTA', handler: (c, u, r) => planes.obtenerPlan(c, u, r.params.id) },
  { metodo: 'POST', ruta: '/planes/:id/revisiones', grupo: 'planes', resumen: 'Recalcular el plan (nueva revisión)', roles: 'SANTA', handler: (c, u, r) => planes.revisarPlan(c, u, r.params.id, r.body) },
  { metodo: 'GET', ruta: '/dashboard/proteccion', grupo: 'planes', resumen: 'Indicadores de protección, captura e incidentes', roles: 'SANTA', handler: (c, u) => planes.dashboardProteccion(c, u) },
  { metodo: 'GET', ruta: '/libro-cambios', grupo: 'planes', resumen: 'Historial de cambios capturados', roles: 'SANTA', handler: (c, u, r) => planes.libroDeCambios(c, u, r.query as any) },

  { metodo: 'POST', ruta: '/integridad/comprobar', grupo: 'verificacion', resumen: 'Comprobar integridad contra una referencia', roles: 'SANTA', handler: (c, u, r) => verif.comprobarIntegridad(c, u, r.body) },
  { metodo: 'GET', ruta: '/planes/:id/reporte', grupo: 'verificacion', resumen: 'Reporte JSON del rescate', roles: 'SANTA', handler: (c, u, r) => verif.obtenerReporte(c, u, r.params.id) },
];

export const PREFIJO = '/api/v1';

function coincide(patron: string, ruta: string): Record<string, string> | null {
  const a = patron.split('/');
  const b = ruta.split('/');
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

export function buscarRuta(metodo: string, ruta: string, grupo?: Grupo) {
  const limpia = ruta.startsWith(PREFIJO) ? ruta.slice(PREFIJO.length) || '/' : ruta;
  for (const r of RUTAS) {
    if (r.metodo !== metodo || (grupo && r.grupo !== grupo)) continue;
    const params = coincide(r.ruta, limpia.replace(/\/$/, ''));
    if (params) return { ruta: r, params };
  }
  return null;
}

export function cuerpoError(e: unknown): { status: number; body: unknown } {
  if (e instanceof AppError) return { status: e.status, body: { error: { codigo: e.code, mensaje: e.message, detalle: e.detalle } } };
  console.error('Error no controlado', e);
  return { status: 500, body: { error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado.' } } };
}
