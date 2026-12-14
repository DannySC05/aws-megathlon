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
