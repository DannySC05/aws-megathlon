import { useEffect, useState } from 'react';
import { Logo } from '../components/Layout';
import { loginCognito, loginLocal } from '../lib/auth';
import { config } from '../lib/config';

const DEV = [
  { u: 'santa', t: 'Santa · Administrador', d: 'Aprueba, elimina, valida el lote, activa el modo seguro y autoriza rescates.' },
  { u: 'supervisor', t: 'Elfo Supervisor', d: 'Consulta, registra, edita y actualiza preparación/entrega.' },
  { u: 'operador', t: 'Elfo Operador', d: 'Consulta y registra solicitudes.' },
];

export function Login({ onListo, error }: { onListo: () => void; error?: string }) {
  const [cargando, setCargando] = useState(false);
  useEffect(() => setCargando(false), [error]);
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <div className="card w-full max-w-md space-y-5 p-6">
        <Logo />
        <div>
          <h1 className="text-xl font-bold">Inicia sesión</h1>
          <p className="mt-1 text-sm text-slate-400">Centro de operaciones del taller de Santa. Tu rol determina lo que puedes hacer; el servidor lo vuelve a comprobar en cada acción.</p>
        </div>
        {error && <p role="alert" className="rounded-lg border border-red-700/60 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}
        {config.auth === 'cognito' ? (
          <button className="btn btn-primary w-full" disabled={cargando} onClick={() => (setCargando(true), void loginCognito())}>
            Entrar con Amazon Cognito
          </button>
        ) : (
          <div className="space-y-2">
            <p className="rounded-lg border border-orange-500/40 bg-orange-500/10 p-2 text-xs text-orange-200">Entorno LOCAL: acceso de desarrollo sin contraseña. En AWS el acceso es con Cognito (Code + PKCE).</p>
            {DEV.map((d) => (
              <button key={d.u} className="btn w-full !items-start !justify-start !py-2.5 text-left" onClick={() => (loginLocal(d.u), onListo())}>
                <span>
                  <span className="block font-semibold">{d.t}</span>
                  <span className="block text-xs font-normal text-slate-400">{d.d}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
