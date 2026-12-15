import { ESTADOS, CAMPOS_EDITABLES, type Estado, type Payload, type Rol } from './types';
import { invalido, prohibido } from './errors';

export type Permiso =
  | 'consultar'
  | 'registrar'
  | 'editar'
  | 'entrega'
  | 'decidir'
  | 'eliminar'
  | 'seguridad'
  | 'rescate'
  | 'modo'
  | 'lote';

/** Matriz de permisos de la arquitectura v5. */
const MATRIZ: Record<Rol, Permiso[]> = {
  SANTA: ['consultar', 'registrar', 'editar', 'entrega', 'decidir', 'eliminar', 'seguridad', 'rescate', 'modo', 'lote'],
  ELFO_SUPERVISOR: ['consultar', 'registrar', 'editar', 'entrega'],
  ELFO_OPERADOR: ['consultar', 'registrar'],
};

export const puede = (rol: Rol, p: Permiso): boolean => MATRIZ[rol].includes(p);
export function exigir(rol: Rol, p: Permiso): void {
  if (!puede(rol, p)) throw prohibido(`El rol ${rol} no tiene el permiso "${p}".`);
}

export function siguienteEstado(e: Estado): Estado | undefined {
  const i = ESTADOS.indexOf(e);
  return i >= 0 && i < ESTADOS.length - 1 ? ESTADOS[i + 1] : undefined;
}

const texto = (v: unknown, campo: string): string => {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > 60) throw invalido(`"${campo}" es obligatorio (máx. 60 caracteres).`);
  return v.trim();
};
const entero = (v: unknown, campo: string, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw invalido(`"${campo}" debe ser un entero entre ${min} y ${max}.`);
  return v;
};

export function validarCampo(campo: (typeof CAMPOS_EDITABLES)[number], v: unknown): string | number {
  switch (campo) {
    case 'edad':
      return entero(v, 'edad', 0, 120);
    case 'cantidad':
      return entero(v, 'cantidad', 1, 99);
    default:
      return texto(v, campo);
  }
}

/** Alta de solicitud: entrega siempre Pendiente. */
export function validarNueva(input: unknown, hoy: string): Payload {
  if (!input || typeof input !== 'object') throw invalido('Cuerpo inválido.');
  const i = input as Record<string, unknown>;
  const fecha = i.fecha_solicitud === undefined ? hoy : i.fecha_solicitud;
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw invalido('"fecha_solicitud" debe tener formato AAAA-MM-DD.');
  const p: Record<string, unknown> = {};
  for (const c of CAMPOS_EDITABLES) p[c] = validarCampo(c, i[c]);
  return { ...(p as Omit<Payload, 'fecha_solicitud' | 'estado_entrega'>), fecha_solicitud: fecha, estado_entrega: 'Pendiente' };
}

export function validarParche(input: unknown): Partial<Pick<Payload, (typeof CAMPOS_EDITABLES)[number]>> {
  if (!input || typeof input !== 'object') throw invalido('Cuerpo inválido.');
  const i = input as Record<string, unknown>;
  const extra = Object.keys(i).filter((k) => !(CAMPOS_EDITABLES as readonly string[]).includes(k) && k !== 'version_esperada' && k !== 'motivo' && k !== 'ubicacion');
  if (extra.length) throw invalido(`Campos no editables: ${extra.join(', ')}.`);
  const out: Record<string, unknown> = {};
  for (const c of CAMPOS_EDITABLES) if (i[c] !== undefined) out[c] = validarCampo(c, i[c]);
  if (!Object.keys(out).length) throw invalido('No hay cambios que aplicar.');
  return out;
}

export function versionEsperada(v: unknown): number {
  return entero(v, 'version_esperada', 0, 1_000_000);
}

const ETIQUETAS: Record<Permiso, string> = {
  consultar: 'Consultar destinatarios, regalos y entregas',
  registrar: 'Registrar solicitudes',
  editar: 'Editar solicitudes según su estado',
  entrega: 'Actualizar preparación y entrega',
  decidir: 'Aprobar o rechazar solicitudes',
  eliminar: 'Eliminar solicitudes',
  seguridad: 'Consultar incidentes y planes de recuperación',
  rescate: 'Aprobar y ejecutar recuperaciones',
  modo: 'Activar/desactivar modo seguro y comprobar integridad',
  lote: 'Validar el lote inicial importado',
};

/** Matriz de permisos expuesta a la interfaz (una sola fuente de verdad: la del backend). */
export function matrizPermisos() {
  return (Object.keys(ETIQUETAS) as Permiso[]).map((p) => ({
    permiso: p,
    etiqueta: ETIQUETAS[p],
    roles: Object.fromEntries((Object.keys(MATRIZ) as Rol[]).map((r) => [r, MATRIZ[r].includes(p)])) as Record<Rol, boolean>,
  }));
}
