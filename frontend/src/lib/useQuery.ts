import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';

/** Carga de datos con estados de carga/error y recarga manual o periódica (sin WebSockets). */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[], opts: { cada?: number; activo?: boolean } = {}) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<ApiError | undefined>();
  const [cargando, setCargando] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const activo = opts.activo ?? true;

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      setData(await fnRef.current());
      setError(undefined);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, 'ERROR', String(e)));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (!activo) return;
    void cargar();
    if (!opts.cada) return;
    const t = setInterval(() => void cargar(true), opts.cada);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, activo, opts.cada]);

  return { data, error, cargando, recargar: () => cargar(true) };
}
