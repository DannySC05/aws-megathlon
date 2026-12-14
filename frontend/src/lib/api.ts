import { getToken, logout } from './auth';
import { config } from './config';

export class ApiError extends Error {
  constructor(public status: number, public codigo: string, mensaje: string, public detalle?: unknown) {
    super(mensaje);
  }
}

async function pedir<T>(metodo: string, ruta: string, opts: { query?: Record<string, string | number | undefined>; body?: unknown } = {}): Promise<T> {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== '') q.set(k, String(v));
  const url = `${config.apiUrl}${ruta}${q.size ? `?${q}` : ''}`;
  let r: Response;
  try {
    r = await fetch(url, { method: metodo, headers: { authorization: `Bearer ${getToken() ?? ''}`, ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch {
    throw new ApiError(0, 'SIN_CONEXION', 'No se pudo conectar con la API. Comprueba que el backend esté en marcha.');
  }
  const texto = await r.text();
  const json = texto ? JSON.parse(texto) : null;
  if (!r.ok) {
    if (r.status === 401) logout();
    throw new ApiError(r.status, json?.error?.codigo ?? 'ERROR', json?.error?.mensaje ?? `Error ${r.status}`, json?.error?.detalle);
  }
  return json as T;
}

export const api = {
  get: <T>(ruta: string, query?: Record<string, string | number | undefined>) => pedir<T>('GET', ruta, { query }),
  post: <T>(ruta: string, body: unknown = {}) => pedir<T>('POST', ruta, { body }),
  put: <T>(ruta: string, body: unknown) => pedir<T>('PUT', ruta, { body }),
  patch: <T>(ruta: string, body: unknown) => pedir<T>('PATCH', ruta, { body }),
  del: <T>(ruta: string, body: unknown) => pedir<T>('DELETE', ruta, { body }),
};
