import { useEffect, useState, type ComponentType } from 'react';
import { Layout, NAV } from './components/Layout';
import { Spinner, Toasts } from './components/ui';
import { api } from './lib/api';
import { completarLoginCognito, getToken } from './lib/auth';
import { config } from './lib/config';
import { useStore, type Usuario } from './lib/store';
import { Configuracion } from './pages/Configuracion';
import { Dashboard } from './pages/Dashboard';
import { Entregas, Solicitudes } from './pages/Solicitudes';
import { Historial } from './pages/Historial';
import { Login } from './pages/Login';
import { Mapa } from './pages/Mapa';
import { Recuperacion } from './pages/Recuperacion';
import { Seguridad } from './pages/Seguridad';
import { Usuarios } from './pages/Usuarios';

const PAGINAS: Record<string, ComponentType> = { dashboard: Dashboard, mapa: Mapa, solicitudes: Solicitudes, entregas: Entregas, seguridad: Seguridad, recuperacion: Recuperacion, historial: Historial, usuarios: Usuarios, configuracion: Configuracion };

const leerRuta = () => window.location.hash.replace(/^#\/?/, '').split('?')[0] || 'dashboard';

export function App() {
  const { usuario, setUsuario } = useStore();
  const [ruta, setRuta] = useState(leerRuta);
  const [estado, setEstado] = useState<'inicio' | 'login' | 'listo'>('inicio');
  const [error, setError] = useState<string>();

  const abrirSesion = async () => {
    try {
      setUsuario(await api.get<Usuario>('/me'));
      setEstado('listo');
    } catch (e) {
      setError((e as Error).message);
      setEstado('login');
    }
  };

  useEffect(() => {
    (async () => {
      try {
        if (config.auth === 'cognito') await completarLoginCognito();
      } catch (e) {
        setError((e as Error).message);
      }
      if (getToken()) await abrirSesion();
      else setEstado('login');
    })();
    const f = () => setRuta(leerRuta());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (estado === 'inicio') return <Spinner texto="Iniciando…" />;
  if (estado === 'login' || !usuario) return <><Login onListo={() => void abrirSesion()} error={error} /><Toasts /></>;

  const permitido = NAV.find((n) => n.id === ruta && n.roles.includes(usuario.rol));
  const id = permitido ? ruta : 'dashboard';
  const Pagina = PAGINAS[id];
  return (
    <Layout pagina={id}>
      {!permitido && ruta !== 'dashboard' && <p className="mb-4 rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 text-sm text-orange-200">Tu rol no tiene acceso a “{ruta}”. Te llevamos al dashboard.</p>}
      <Pagina />
      <Toasts />
    </Layout>
  );
}
