import { config } from './config';

/**
 * Proveedor de sesión. El frontend solo conoce un access token; nunca credenciales de AWS.
 *  - local: usuarios de DESARROLLO (token "dev:<usuario>").
 *  - cognito: formulario propio (InitiateAuth USER_PASSWORD_AUTH contra Cognito por HTTPS) o, como alternativa,
 *    Hosted UI con Authorization Code + PKCE. Cliente público, sin secreto. Se guarda el ID token (trae el correo).
 */
const K_TOKEN = 'np_token';
const K_VERIF = 'np_pkce';
const K_HOSTED = 'np_hosted';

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

const region = () => config.cognitoDomain.match(/\.auth\.([a-z0-9-]+)\.amazoncognito\.com/)?.[1] ?? 'us-east-1';

const ERRORES: Record<string, string> = {
  NotAuthorizedException: 'Correo o contraseña incorrectos.',
  UserNotFoundException: 'Correo o contraseña incorrectos.',
  UserNotConfirmedException: 'Tu usuario aún no está confirmado. Pide a Santa que lo active.',
  PasswordResetRequiredException: 'Debes restablecer tu contraseña. Pide ayuda a Santa.',
  TooManyRequestsException: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
  LimitExceededException: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
};

/** Inicio de sesión con el formulario de la app. La contraseña viaja solo a Cognito por HTTPS; nunca a nuestra API. */
export async function loginPassword(correo: string, clave: string) {
  let r: Response;
  try {
    r = await fetch(`https://cognito-idp.${region()}.amazonaws.com/`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'AWSCognitoIdentityProviderService.InitiateAuth' },
      body: JSON.stringify({ AuthFlow: 'USER_PASSWORD_AUTH', ClientId: config.cognitoClientId, AuthParameters: { USERNAME: correo.trim(), PASSWORD: clave } }),
    });
  } catch {
    throw new Error('No se pudo contactar con el servicio de acceso. Revisa tu conexión.');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const tipo = String(j.__type ?? '').split('#').pop() ?? '';
    if (tipo === 'InvalidParameterException' && /USER_PASSWORD_AUTH/.test(j.message ?? '')) throw new Error('El acceso con contraseña aún no está habilitado: vuelve a desplegar la infraestructura.');
    throw new Error(ERRORES[tipo] ?? 'No se pudo iniciar sesión. Inténtalo de nuevo.');
  }
  if (j.ChallengeName === 'NEW_PASSWORD_REQUIRED') throw new Error('Tu usuario debe definir una contraseña nueva. Pide a Santa que la establezca.');
  const id = j.AuthenticationResult?.IdToken as string | undefined;
  if (!id) throw new Error('Cognito no devolvió una sesión válida.');
  sessionStorage.setItem(K_TOKEN, id);
  sessionStorage.removeItem(K_HOSTED);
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
  const j = (await r.json()) as { id_token: string };
  sessionStorage.setItem(K_TOKEN, j.id_token);
  sessionStorage.setItem(K_HOSTED, '1');
  sessionStorage.removeItem(K_VERIF);
  return true;
}

/** Identidad de la sesión (del token de Cognito): sub y correo, para mostrar nombres legibles. */
export function sesionActual(): { sub?: string; email?: string } {
  const t = sessionStorage.getItem(K_TOKEN);
  if (!t || !t.includes('.')) return {};
  try {
    const c = JSON.parse(decodeURIComponent(escape(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))));
    return { sub: c.sub, email: c.email };
  } catch {
    return {};
  }
}

export function logout() {
  sessionStorage.removeItem(K_TOKEN);
  const hosted = sessionStorage.getItem(K_HOSTED);
  sessionStorage.removeItem(K_HOSTED);
  if (config.auth === 'cognito' && hosted) {
    const p = new URLSearchParams({ client_id: config.cognitoClientId, logout_uri: redirectUri() });
    window.location.assign(`https://${config.cognitoDomain}/logout?${p}`);
  } else window.location.reload();
}
