import { AppError, noAutenticado, prohibido } from './domain/errors';
import { ROLES, type Rol, type Usuario } from './domain/types';

export interface EntradaAuth {
  entorno: 'local' | 'aws';
  authorization?: string;
  /** Claims del JWT ya validado por el autorizador de API Gateway (solo AWS). */
  claims?: Record<string, unknown>;
}

/** Usuarios de DESARROLLO: solo existen con AUTH_PROVIDER=local; nunca se aceptan en el entorno AWS. */
export const USUARIOS_DEV: Record<string, Usuario> = {
  santa: { sub: 'dev-santa', usuario: 'santa', rol: 'SANTA' },
  supervisor: { sub: 'dev-supervisor', usuario: 'supervisor', rol: 'ELFO_SUPERVISOR' },
  operador: { sub: 'dev-operador', usuario: 'operador', rol: 'ELFO_OPERADOR' },
};

export function gruposDe(valor: unknown): string[] {
  if (Array.isArray(valor)) return valor.map(String);
  if (typeof valor === 'string') return valor.replace(/[[\]"]/g, '').split(/[,\s]+/).filter(Boolean);
  return [];
}

export function autenticar(e: EntradaAuth): Usuario {
  if (e.entorno === 'local') {
    const m = /^Bearer dev:(\w+)$/.exec(e.authorization ?? '');
    const u = m && USUARIOS_DEV[m[1]];
    if (!u) throw noAutenticado();
    return u;
  }
  const c = e.claims;
  if (!c?.sub) throw noAutenticado();
  // API Gateway ya validó firma, emisor y audiencia (cliente de la app). Se aceptan el access token y el ID token;
  // el ID token trae el correo, que es lo que se muestra como autor de cada cambio.
  if (c.token_use && c.token_use !== 'access' && c.token_use !== 'id') throw new AppError(401, 'TOKEN_INVALIDO', 'Token de Cognito no válido para la API.');
  const grupos = gruposDe(c['cognito:groups']);
  const rol = ROLES.find((r) => grupos.includes(r)) as Rol | undefined; // prioridad: SANTA > SUPERVISOR > OPERADOR
  if (!rol) throw prohibido('Tu usuario no pertenece a ningún grupo de la aplicación.');
  return { sub: String(c.sub), usuario: String(c.email ?? c.username ?? c['cognito:username'] ?? c.sub), rol };
}
