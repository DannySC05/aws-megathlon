import { sesionActual } from './auth';

export const nf = new Intl.NumberFormat('es-EC');
export const fechaHora = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const hora = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }) : '—');
export const hace = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? `hace ${s} s` : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : `hace ${Math.round(s / 86400)} d`;
};

export const ESTADOS = ['Pendiente', 'En preparacion', 'Listo para envio', 'Enviado', 'Entregado'] as const;
export type Estado = (typeof ESTADOS)[number];
export const ETIQUETA: Record<Estado, string> = { Pendiente: 'Pendiente', 'En preparacion': 'En preparación', 'Listo para envio': 'Listo para envío', Enviado: 'Enviado', Entregado: 'Entregado' };
export const COLOR_ESTADO: Record<Estado, string> = { Pendiente: '#fb923c', 'En preparacion': '#3b82f6', 'Listo para envio': '#facc15', Enviado: '#22c55e', Entregado: '#22d3ee' };
export const ROL_ETIQUETA = { SANTA: 'Santa · Administrador', ELFO_SUPERVISOR: 'Elfo Supervisor', ELFO_OPERADOR: 'Elfo Operador' } as const;

export const campos = (c: unknown): string => (Array.isArray(c) ? c : c && typeof c === 'object' ? Object.keys(c) : []).join(', ') || '—';
export const TIPO_INCIDENTE: Record<string, string> = { ELIMINACIONES_MASIVAS: 'Borrado masivo', MODIFICACION_SOSPECHOSA: 'Modificación directa', ALTA_DIRECTA: 'Alta directa', MANUAL: 'Reporte manual' };
export const nombreIncidente = (i: { numero?: number; tipo: string }) => `Incidente #${i.numero ?? '?'} · ${TIPO_INCIDENTE[i.tipo] ?? i.tipo}`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SISTEMA: Record<string, string> = { ESCUDO: 'Escudo (rescate)', 'SANTA/APLICACION': 'Santa (app)', IMPORTACION: 'Carga del CSV', ESCRITURA_DIRECTA: 'Escritura directa' };
/** Nombre legible del autor de un cambio: correo; el propio usuario si el registro antiguo guardó su código de Cognito; o un código corto. */
export function persona(a?: string | null): string {
  if (!a) return '—';
  if (SISTEMA[a]) return SISTEMA[a];
  if (UUID.test(a)) {
    const yo = sesionActual();
    return yo.sub === a && yo.email ? yo.email : `Usuario ${a.slice(0, 4)}…${a.slice(-4)}`;
  }
  return a;
}
/** IDs antiguos APP-<uuid> se muestran cortos (el ID completo queda en el tooltip); los nuevos ya son APP-0001. */
export const idCorto = (id: string) => (/^APP-[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id) ? `APP-${id.slice(4, 12)}…` : id);
