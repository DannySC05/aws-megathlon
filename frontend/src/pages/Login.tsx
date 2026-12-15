import { useState, type FormEvent } from 'react';
import { loginCognito, loginLocal, loginPassword } from '../lib/auth';
import { config } from '../lib/config';

const DEV = [
  { u: 'santa', t: 'Santa · Administrador', d: 'Aprueba, elimina, valida el lote, modo seguro y rescates.' },
  { u: 'supervisor', t: 'Elfo Supervisor', d: 'Consulta, registra, edita y gestiona entregas.' },
  { u: 'operador', t: 'Elfo Operador', d: 'Consulta y registra solicitudes.' },
];

function Montana({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 56" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
      <path d="M6 50 L44 12 L62 30 L78 14 L114 50" />
      <path d="M36 50 L58 28" strokeWidth="4" opacity=".55" />
      <path d="M74 6 l6 -4" strokeWidth="3" />
    </svg>
  );
}

const IcoUsuario = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" /></svg>
);
const IcoCandado = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zm2 0h6V7a3 3 0 0 0-6 0z" /></svg>
);
const IcoOjo = ({ tachado }: { tachado: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {tachado && <path d="M4 4l16 16" />}
  </svg>
);

export function Login({ onListo, error }: { onListo: () => void; error?: string }) {
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [ver, setVer] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [fallo, setFallo] = useState<string | undefined>(error);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!correo.trim() || !clave) return setFallo('Escribe tu correo y tu contraseña.');
    setCargando(true);
    setFallo(undefined);
    try {
      await loginPassword(correo, clave);
      setClave('');
      onListo();
    } catch (x) {
      setFallo((x as Error).message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="login-fondo relative flex min-h-full items-center justify-center overflow-hidden p-4 lg:justify-end lg:pr-[7vw]">
      <img src="/login-escena.jpg" alt="" className="login-escena pointer-events-none absolute inset-y-0 left-0 h-full w-full object-cover lg:w-[62%]" />
      <div className="nieve pointer-events-none absolute inset-0" aria-hidden="true" />

      <main className="login-tarjeta relative w-full max-w-[440px] rounded-[28px] px-8 py-10 sm:px-10">
        <div className="flex flex-col items-center text-center">
          <Montana className="h-12 w-28 text-white" />
          <h1 className="mt-3 text-[28px] font-semibold tracking-[0.32em] text-white">NORTH POLE</h1>
          <p className="mt-1 text-sm tracking-wide text-slate-300">Control. Secure. Anywhere.</p>
        </div>

        <div className="my-6 flex items-center gap-3 text-slate-300/80" aria-hidden="true">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-white/25" />❄<span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/25" />
        </div>

        <div className="text-center">
          <h2 className="text-2xl font-semibold text-white">Iniciar Sesión</h2>
          <p className="mt-1 text-sm text-slate-300">Accede al panel de control de North Pole</p>
        </div>

        {config.auth === 'cognito' ? (
          <form className="mt-6 space-y-4" onSubmit={enviar} noValidate>
            <label className="login-campo">
              <span className="text-slate-300"><IcoUsuario /></span>
              <span className="sr-only">Correo</span>
              <input type="email" autoComplete="username" placeholder="Usuario (correo)" value={correo} onChange={(e) => setCorreo(e.target.value)} disabled={cargando} />
            </label>
            <label className="login-campo">
              <span className="text-slate-300"><IcoCandado /></span>
              <span className="sr-only">Contraseña</span>
              <input type={ver ? 'text' : 'password'} autoComplete="current-password" placeholder="Contraseña" value={clave} onChange={(e) => setClave(e.target.value)} disabled={cargando} />
              <button type="button" className="text-slate-300 hover:text-white" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                <IcoOjo tachado={!ver} />
              </button>
            </label>
            {fallo && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-950/50 px-3 py-2 text-sm text-red-100">{fallo}</p>}
            <button className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-slate-100 text-lg font-semibold text-noche-900 shadow-lg transition hover:bg-white disabled:opacity-60" disabled={cargando}>
              {cargando ? 'Ingresando…' : <>Ingresar <span aria-hidden="true">›</span></>}
            </button>
            <div className="flex items-center gap-3 pt-1 text-sm text-slate-400" aria-hidden="true">
              <span className="h-px flex-1 bg-white/15" />o<span className="h-px flex-1 bg-white/15" />
            </div>
            <button type="button" className="w-full text-center text-sm text-slate-300 underline-offset-4 hover:text-white hover:underline" onClick={() => void loginCognito()}>
              Entrar con la página segura de Amazon Cognito
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-2">
            <p className="rounded-xl border border-orange-400/40 bg-orange-500/10 px-3 py-2 text-xs text-orange-100">Entorno LOCAL: acceso de desarrollo sin contraseña. En AWS se usa Amazon Cognito.</p>
            {DEV.map((d) => (
              <button key={d.u} className="w-full rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-left transition hover:bg-white/10" onClick={() => (loginLocal(d.u), onListo())}>
                <span className="block font-semibold text-white">{d.t}</span>
                <span className="block text-xs text-slate-300">{d.d}</span>
              </button>
            ))}
          </div>
        )}

        <p className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-300">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.6 8 11 4.6-1.4 8-6 8-11V5z" /></svg>
          Tu seguridad, nuestra prioridad
        </p>
      </main>
    </div>
  );
}
