import { ErrorBox, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { config } from '../lib/config';
import { ROL_ETIQUETA } from '../lib/format';
import { useStore, type Rol } from '../lib/store';
import { useQuery } from '../lib/useQuery';

interface Fila { permiso: string; etiqueta: string; roles: Record<Rol, boolean> }
const ROLES: Rol[] = ['SANTA', 'ELFO_SUPERVISOR', 'ELFO_OPERADOR'];

export function Usuarios() {
  const u = useStore((s) => s.usuario)!;
  const m = useQuery(() => api.get<Fila[]>('/permisos'), []);
  return (
    <div className="space-y-4">
      <section className="card">
        <h2 className="card-title">Tu sesión</h2>
        <p className="text-sm">{u.usuario} · <b>{ROL_ETIQUETA[u.rol]}</b></p>
        <p className="mt-1 text-xs text-slate-400">{config.auth === 'cognito' ? 'Identidad y grupos gestionados por Amazon Cognito. El rol sale de los grupos del token y el servidor lo valida en cada petición.' : 'Entorno local: usuarios de desarrollo sin contraseña. En AWS el acceso es con Cognito.'}</p>
      </section>
      <section className="card !p-0 overflow-x-auto">
        <h2 className="card-title p-4 pb-0">Matriz de roles y permisos</h2>
        {m.error ? <div className="p-4"><ErrorBox error={m.error} reintentar={m.recargar} /></div> : !m.data ? <Spinner /> : (
          <table className="w-full min-w-[560px]"><thead className="border-b border-noche-700"><tr><th className="th">Permiso</th>{ROLES.map((r) => <th key={r} className={`th text-center ${r === u.rol ? 'text-navidad-400' : ''}`}>{ROL_ETIQUETA[r]}</th>)}</tr></thead>
            <tbody>{m.data.map((f) => <tr key={f.permiso} className="border-b border-noche-700/50"><td className="td">{f.etiqueta}</td>{ROLES.map((r) => <td key={r} className="td text-center" aria-label={f.roles[r] ? 'Permitido' : 'No permitido'}>{f.roles[r] ? <span className="text-emerald-400">✔</span> : <span className="text-slate-600">—</span>}</td>)}</tr>)}</tbody></table>
        )}
      </section>
      <p className="text-xs text-slate-500">Cada cambio queda atribuido a quien lo hizo. Esta pantalla no crea usuarios: la administración de identidades se hace en Cognito.</p>
    </div>
  );
}
