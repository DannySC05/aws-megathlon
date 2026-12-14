import { useEffect, useRef, useState } from 'react';
import { deliveryStates, incident, references, sampleObservations } from './demo';

type Screen = 'dashboard' | 'incidentes' | 'incidente' | 'plan' | 'resultado';
const format = new Intl.NumberFormat('es-EC');
const routes: Screen[] = ['dashboard', 'incidentes', 'incidente', 'plan', 'resultado'];

function readScreen(): Screen {
  const hash = window.location.hash.slice(1);
  return routes.find(route => route === hash) ?? 'dashboard';
}

function Dashboard() {
  const [country, setCountry] = useState('');
  const [state, setState] = useState('');
  const observations = sampleObservations.filter(observation => !country || observation.country === country);
  const counts = deliveryStates.map((label, index) =>
    !state || state === label ? observations.reduce((sum, row) => sum + row.counts[index], 0) : 0,
  );
  const units = observations.reduce((sum, row) => sum + row.units.reduce(
    (subtotal, count, index) => subtotal + (!state || state === deliveryStates[index] ? count : 0), 0,
  ), 0);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const delivered = total ? Math.round(100 * counts[4] / total) : 0;

  return (
    <div className="grid items-start gap-[18px] min-[721px]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      <section className="panel">
        <h2>Operación del taller</h2>
        <p aria-live="polite"><strong>{format.format(units)} unidades</strong> · {delivered} % de solicitudes entregadas</p>
        <div className="mt-3.5 flex flex-wrap gap-3 text-sm">
          <label>País<select value={country} onChange={event => setCountry(event.target.value)}>
            <option value="">Todos</option>
            {sampleObservations.map(row => <option key={row.country}>{row.country}</option>)}
          </select></label>
          <label>Estado<select value={state} onChange={event => setState(event.target.value)}>
            <option value="">Todos</option>
            {deliveryStates.map(label => <option key={label}>{label}</option>)}
          </select></label>
        </div>
        <div aria-live="polite">
          <dl className="my-4 grid grid-cols-[repeat(auto-fit,minmax(105px,1fr))] gap-2">
            <div className="metric metric-total"><dt>Total</dt><dd>{format.format(total)}</dd></div>
            {deliveryStates.map((label, index) => (
              <div className="metric" key={label}><dt>{label}</dt><dd>{format.format(counts[index])}</dd></div>
            ))}
          </dl>
        </div>
        <small>Observación de ejemplo · 14 dic, 10:42</small>
      </section>
      <section className="panel protection">
        <h2>Protección del taller</h2>
        <div className="alert my-4">
          <p className="eyebrow">Alta · Pendiente de revisión</p>
          <h3>{incident.title}</h3>
          <p>Se observaron tres solicitudes eliminadas. El incidente requiere revisión de Santa.</p>
          <a className="button primary mt-3" href="#incidente">Revisar incidente</a>
        </div>
        <p><strong>Captura operativa</strong> <small>· Observada a las 10:42</small></p>
        <p className="mb-4"><strong>Rescates en curso</strong> · 0</p>
        <a className="button" href="#incidentes">Ir al centro de rescate</a>
      </section>
    </div>
  );
}

export function App() {
  const [screen, setScreen] = useState(readScreen);
  const [reference, setReference] = useState(0);
  const [plan, setPlan] = useState<'nuevo' | 'preparado' | 'aprobado'>('nuevo');
  const heading = useRef<HTMLHeadingElement>(null);
  const view = (screen === 'plan' || screen === 'resultado') && plan === 'nuevo'
    ? 'incidente'
    : screen === 'resultado' && plan !== 'aprobado' ? 'plan' : screen;
  const isDashboard = view === 'dashboard';

  useEffect(() => {
    const readHash = () => {
      setScreen(readScreen());
    };
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, []);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [view]);

  return (
    <>
      <header className="site-header">
        <div className="shell flex flex-wrap items-center gap-4 py-4">
          <a href="#dashboard" className="brand"><span aria-hidden="true" className="gift" />Megathlon</a>
          <nav className="flex flex-wrap gap-2" aria-label="Navegación de Santa">
            <a className="button nav" aria-current={isDashboard ? 'page' : undefined} href="#dashboard">Dashboard</a>
            <a className="button nav" aria-current={!isDashboard ? 'page' : undefined} href="#incidentes">Centro de rescate</a>
          </nav>
          <span className="role">Santa · Administrador</span>
        </div>
      </header>
      <main className="shell py-8">
        <div className="hero mb-6">
          <h1 ref={heading} tabIndex={-1}>{isDashboard ? 'Dashboard del taller' : 'Centro de rescate'}</h1>
          <p>{isDashboard ? 'Resumen de operación y protección' : view === 'incidentes' ? 'Incidentes y recuperaciones' : 'Incidentes / ' + incident.id}</p>
        </div>
        <div hidden={!isDashboard}><Dashboard /></div>
        {!isDashboard && (view === 'incidentes' ? (
          <section className="panel">
            <h2>Incidentes pendientes</h2>
            <div className="alert mt-4">
              <p className="eyebrow">{incident.severity}</p>
              <h3>{incident.id} · {incident.title}</h3>
              <p>Tres solicitudes afectadas · 10:41</p>
              <a className="button primary mt-3" href="#incidente">Revisar incidente</a>
            </div>
          </section>
        ) : (
          <div className="grid items-start gap-5 md:grid-cols-[1fr_2fr]">
            <aside className="panel">
              <h2>{incident.id}</h2>
              <p>{incident.title}</p>
              <ol className="my-4 list-decimal space-y-1 pl-5">
                {([['incidente', 'Revisar incidente'], ['plan', 'Revisar el plan'], ['resultado', 'Verificar resultado']] as const).map(([step, label]) =>
                  <li key={step} aria-current={step === view ? 'step' : undefined}>{label}</li>,
                )}
              </ol>
              <a className="button" href="#incidentes">Ver incidentes</a>
            </aside>
            <section className="panel">
              {view === 'incidente' && <>
                <h2>Revisar incidente</h2>
                <p>El historial de captura registra la eliminación de tres solicitudes.</p>
                <p className="my-3">{incident.affected.join(' · ')}</p>
                <label>Referencia de recuperación
                  <select value={reference} onChange={event => {
                    setReference(Number(event.target.value));
                    setPlan('nuevo');
                  }}>
                    {references.map(({ label }, index) => <option key={label} value={index}>{label}</option>)}
                  </select>
                </label>
                <button className="button primary mt-4" onClick={() => {
                  setPlan('preparado');
                  window.location.hash = 'plan';
                }}>Preparar plan</button>
              </>}
              {view === 'plan' && <>
                <h2>Revisar el plan</h2>
                <p>{incident.affected.join(' · ')}</p>
                <p>Referencia · {references[reference].label}</p>
                <p>Revisión 1 · Huella de ejemplo <code>{references[reference].fingerprint}</code></p>
                <div className="my-4 grid gap-3 sm:grid-cols-2">
                  <div className="metric"><h3>Estado observado</h3><p>Tres solicitudes ausentes.</p></div>
                  <div className="metric"><h3>Cambio propuesto</h3><p>Restaurarlas desde la referencia si siguen ausentes.</p></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a className="button" href="#incidente">Volver al incidente</a>
                  <button className="button primary" onClick={() => {
                    setPlan('aprobado');
                    window.location.hash = 'resultado';
                  }}>Aprobar revisión 1 · Simulación</button>
                </div>
              </>}
              {view === 'resultado' && <>
                <h2>Recuperación parcial</h2>
                <p><strong>{incident.affected[0]} y {incident.affected[1]} restauradas y verificadas.</strong> Los campos coinciden con la referencia.</p>
                <div className="alert my-4"><strong>{incident.affected[2]} · Conflicto pendiente.</strong> La solicitud reapareció después de preparar el plan. Se conservó su estado actual.</div>
                <a className="button" href="#dashboard">Volver al dashboard</a>
              </>}
            </section>
          </div>
        ))}
        <footer className="mt-6"><small>Maqueta navideña · Datos de ejemplo · La aprobación se simula en el navegador.</small></footer>
      </main>
    </>
  );
}
