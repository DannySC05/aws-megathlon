import { useState } from 'react';
import { api } from '../lib/api';
import { config } from '../lib/config';
import { useStore } from '../lib/store';
import { useQuery } from '../lib/useQuery';

export function Configuracion() {
  const u = useStore((s) => s.usuario)!;
  const modo = useQuery(() => api.get<{ modo: string }>('/modo'), []);
  const [prueba, setPrueba] = useState<string>();
  return (
    <div className="space-y-4">
      <section className="card">
        <h2 className="card-title">Entorno</h2>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-slate-400">URL de la API</dt><dd className="break-all font-mono text-xs">{config.apiUrl}</dd></div>
          <div><dt className="text-xs text-slate-400">Autenticación</dt><dd>{config.auth === 'cognito' ? 'Amazon Cognito (Code + PKCE)' : 'Usuarios de desarrollo (local)'}</dd></div>
          <div><dt className="text-xs text-slate-400">Modo de la aplicación</dt><dd>{modo.data?.modo ?? '…'}</dd></div>
          <div><dt className="text-xs text-slate-400">Rol</dt><dd>{u.rol}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">La interfaz no contiene credenciales de AWS: solo habla con la API y usa el token de sesión de Cognito.</p>
      </section>
      <section className="card">
        <h2 className="card-title">Comprobar conexión</h2>
        <button className="btn" onClick={async () => { try { const t = performance.now(); await api.get('/me'); setPrueba(`API disponible (${Math.round(performance.now() - t)} ms).`); } catch (e) { setPrueba((e as Error).message); } }}>Probar API</button>
        {prueba && <p className="mt-2 text-sm" aria-live="polite">{prueba}</p>}
      </section>
    </div>
  );
}
