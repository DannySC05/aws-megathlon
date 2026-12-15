import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { logout } from '../lib/auth';
import { config } from '../lib/config';
import { ROL_ETIQUETA } from '../lib/format';
import { useStore, type Rol } from '../lib/store';
import { useQuery } from '../lib/useQuery';
import { Badge } from './ui';

export interface ItemNav {
  id: string;
  etiqueta: string;
  icono: string;
  roles: Rol[];
}
const TODOS: Rol[] = ['SANTA', 'ELFO_SUPERVISOR', 'ELFO_OPERADOR'];
export const NAV: ItemNav[] = [
  { id: 'dashboard', etiqueta: 'Dashboard', icono: '⌂', roles: TODOS },
  { id: 'mapa', etiqueta: 'Mapa Mundial', icono: '◍', roles: TODOS },
  { id: 'solicitudes', etiqueta: 'Solicitudes', icono: '☰', roles: TODOS },
  { id: 'entregas', etiqueta: 'Entregas', icono: '⛟', roles: TODOS },
  { id: 'seguridad', etiqueta: 'Centro de Seguridad', icono: '⛨', roles: ['SANTA'] },
  { id: 'recuperacion', etiqueta: 'Recuperación', icono: '⟲', roles: ['SANTA'] },
  { id: 'historial', etiqueta: 'Historial de Cambios', icono: '≡', roles: ['SANTA'] },
  { id: 'usuarios', etiqueta: 'Usuarios y Permisos', icono: '☺', roles: TODOS },
  { id: 'configuracion', etiqueta: 'Configuración', icono: '⚙', roles: TODOS },
];

export function Logo() {
  return (
    <div className="flex items-center gap-3">
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M4 30 L20 8 L36 30 Z" fill="#e5e7eb" />
        <path d="M13 30 L20 20 L27 30 Z" fill="#9fd8ff" />
        <path d="M8 14 Q20 -2 32 14 Q20 10 8 14 Z" fill="#d3182f" />
        <circle cx="31" cy="13" r="3.2" fill="#fff" />
      </svg>
      <div className="leading-tight">
        <div className="text-lg font-extrabold tracking-wide">NORTH POLE</div>
        <div className="text-[11px] font-semibold uppercase tracking-[.18em] text-slate-300">Delivery Center</div>
      </div>
    </div>
  );
}

export function Layout({ pagina, children }: { pagina: string; children: ReactNode }) {
  const usuario = useStore((s) => s.usuario)!;
  const incidentes = useStore((s) => s.incidentesAbiertos);
  const setIncidentes = useStore((s) => s.setIncidentes);
  const [menu, setMenu] = useState(false);
  const [ahora, setAhora] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const modo = useQuery(() => api.get<{ modo: string }>('/modo'), [], { cada: 20_000 });
  useQuery(
    async () => {
      const p = await api.get<{ incidentes: { abiertos: number } }>('/dashboard/proteccion');
      setIncidentes(p.incidentes.abiertos);
      return p;
    },
    [],
    { cada: 30_000, activo: usuario.rol === 'SANTA' },
  );
  const items = NAV.filter((n) => n.roles.includes(usuario.rol));
  const m = modo.data?.modo;

  return (
    <div className="flex min-h-full">
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 shrink-0 border-r border-noche-600/60 bg-noche-900/95 p-4 backdrop-blur transition-transform lg:static lg:translate-x-0 ${menu ? 'translate-x-0' : '-translate-x-full'}`}>
        <Logo />
        <nav className="mt-6 flex flex-col gap-1" aria-label="Navegación principal">
          {items.map((n) => (
            <a key={n.id} href={`#/${n.id}`} onClick={() => setMenu(false)} aria-current={pagina === n.id ? 'page' : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${pagina === n.id ? 'bg-navidad-500 text-white shadow-lg shadow-red-900/30' : 'text-slate-300 hover:bg-noche-700'}`}>
              <span className="w-5 text-center text-base">{n.icono}</span>
              <span className="flex-1">{n.etiqueta}</span>
              {n.id === 'seguridad' && incidentes > 0 && <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white" title="Incidentes abiertos">{incidentes}</span>}
            </a>
          ))}
        </nav>
        <p className="absolute inset-x-4 bottom-4 text-[11px] leading-snug text-slate-500">
          {config.auth === 'local' ? 'Entorno LOCAL · usuarios de desarrollo' : 'Entorno AWS · sesión Cognito'}
        </p>
      </aside>
      {menu && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMenu(false)} />}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-noche-600/40 bg-noche-950/80 px-4 py-3 backdrop-blur lg:px-6">
          <button className="btn lg:hidden" onClick={() => setMenu(true)} aria-label="Abrir menú">
            ☰
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">¡Hola, {usuario.rol === 'SANTA' ? 'Santa' : ROL_ETIQUETA[usuario.rol]}!</h1>
            <p className="truncate text-xs text-slate-400">Aquí tienes un resumen del estado de nuestras entregas en todo el mundo.</p>
          </div>
          {m && (
            <Badge color={m === 'NORMAL' ? 'verde' : 'naranja'} title="Modo de la aplicación">
              {m === 'NORMAL' ? '● Modo normal' : '■ Modo seguro: escrituras bloqueadas'}
            </Badge>
          )}
          <span className="hidden text-xs text-slate-400 sm:block">{ahora.toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' })}</span>
          <div className="flex items-center gap-2 rounded-full border border-noche-600 bg-noche-800 py-1 pl-3 pr-1.5 text-xs">
            <span className="font-medium">{ROL_ETIQUETA[usuario.rol]}</span>
            <button className="btn !min-h-0 !rounded-full !px-2.5 !py-0.5 text-xs" onClick={logout}>
              Salir
            </button>
          </div>
        </header>
        <main className="p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
