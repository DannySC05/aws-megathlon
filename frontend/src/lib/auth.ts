import { config } from './config';

/**
 * Proveedor de sesión. El frontend solo conoce un access token; nunca credenciales de AWS.
 *  - local: usuarios de DESARROLLO (token "dev:<usuario>").
 *  - cognito: Hosted UI con Authorization Code + PKCE (cliente público, sin secreto).
 */
const K_TOKEN = 'np_token';
const K_VERIF = 'np_pkce';

export const redirectUri = () => window.location.origin + '/';

const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function getToken(): string | null {
  const t = sessionStorage.getItem(K_TOKEN);
  if (!t) return null;
  if (config.auth === 'cognito') {
    try {
      const exp = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp as number;
      if (exp * 1000 < Date.now()) {
        sessionStorage.removeItem(K_TOKEN);
        return null;
      }
    } catch {
      return null;
    }
  }
  return t;
}

export function loginLocal(usuario: string) {
  sessionStorage.setItem(K_TOKEN, `dev:${usuario}`);
}

export async function loginCognito() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)).buffer);
  sessionStorage.setItem(K_VERIF, JSON.stringify({ verifier, state }));
  const p = new URLSearchParams({ response_type: 'code', client_id: config.cognitoClientId, redirect_uri: redirectUri(), scope: 'openid email profile', code_challenge: challenge, code_challenge_method: 'S256', state });
  window.location.assign(`https://${config.cognitoDomain}/oauth2/authorize?${p}`);
}

/** Si la URL trae ?code=..., intercambia el código por tokens (PKCE) y limpia la URL. */
export async function completarLoginCognito(): Promise<boolean> {
  const q = new URLSearchParams(window.location.search);
  const code = q.get('code');
  if (!code) return false;
  const guardado = JSON.parse(sessionStorage.getItem(K_VERIF) ?? 'null') as { verifier: string; state: string } | null;
  window.history.replaceState({}, '', window.location.pathname + window.location.hash);
  if (!guardado || guardado.state !== q.get('state')) throw new Error('Estado de autenticación inválido.');
  const r = await fetch(`https://${config.cognitoDomain}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.cognitoClientId, code, redirect_uri: redirectUri(), code_verifier: guardado.verifier }),
  });
  if (!r.ok) throw new Error('No se pudo completar el inicio de sesión con Cognito.');
  const j = (await r.json()) as { access_token: string };
  sessionStorage.setItem(K_TOKEN, j.access_token);
  sessionStorage.removeItem(K_VERIF);
  return true;
}

export function logout() {
  sessionStorage.removeItem(K_TOKEN);
  if (config.auth === 'cognito') {
    const p = new URLSearchParams({ client_id: config.cognitoClientId, logout_uri: redirectUri() });
    window.location.assign(`https://${config.cognitoDomain}/logout?${p}`);
  } else window.location.reload();
}
