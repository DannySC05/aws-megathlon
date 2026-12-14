import { createHash } from 'node:crypto';
import { CAMPOS_EDITABLES, type Payload, type Solicitud } from './types';

/**
 * Representación canónica: claves ordenadas, ausencia (undefined) distinta de null,
 * tipos preservados (número vs cadena) y listas en su orden.
 */
export function canonical(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return (
      '{' +
      Object.keys(o)
        .filter((k) => o[k] !== undefined)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(o[k]))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(v);
}

export const sha256 = (s: string | Buffer): string => createHash('sha256').update(s).digest('hex');

/** SHA-256 del contenido canónico {id_solicitud, ...payload}: las diez columnas del CSV. */
export const hashContenido = (s: Pick<Solicitud, 'id_solicitud' | 'payload'>): string =>
  sha256(canonical({ id_solicitud: s.id_solicitud, ...s.payload }));

/** Hash de los campos editables: vincula aprobaciones (individuales o de lote) al contenido aprobado. */
export function hashEditable(s: { id_solicitud: string; payload: Payload }): string {
  const o: Record<string, unknown> = { id_solicitud: s.id_solicitud };
  for (const c of CAMPOS_EDITABLES) o[c] = s.payload[c];
  return sha256(canonical(o));
}
