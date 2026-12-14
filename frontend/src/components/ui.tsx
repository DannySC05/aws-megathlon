import { useEffect, type ReactNode } from 'react';
import type { ApiError } from '../lib/api';
import { useStore } from '../lib/store';

export const Spinner = ({ texto = 'Cargando…' }: { texto?: string }) => (
  <div className="flex items-center gap-3 p-6 text-sm text-slate-400" role="status">
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-hielo-400 border-t-transparent" />
    {texto}
  </div>
);

export const ErrorBox = ({ error, reintentar }: { error: ApiError; reintentar?: () => void }) => (
  <div className="rounded-xl border border-red-700/60 bg-red-950/40 p-4 text-sm text-red-200" role="alert">
    <p className="font-semibold">No se pudo cargar la información</p>
    <p className="mt-1 text-red-300/90">{error.message}</p>
    {reintentar && (
      <button className="btn mt-3" onClick={reintentar}>
        Reintentar
      </button>
    )}
  </div>
);

export const Vacio = ({ texto }: { texto: string }) => <p className="p-6 text-center text-sm text-slate-500">{texto}</p>;

const COLORES: Record<string, string> = {
  rojo: 'bg-red-500/15 text-red-300 border-red-500/40',
  naranja: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  amarillo: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/40',
  verde: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  azul: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  violeta: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
  gris: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
};
export const Badge = ({ color = 'gris', children, title }: { color?: keyof typeof COLORES; children: ReactNode; title?: string }) => (
  <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${COLORES[color]}`}>
    {children}
  </span>
);

export const critColor = (c: string) => (c === 'ALTA' ? 'rojo' : c === 'MEDIA' ? 'naranja' : 'azul');
export const gestionColor = (g: string) => (g === 'APROBADA' ? 'verde' : g === 'RECHAZADA' ? 'rojo' : g === 'PENDIENTE' ? 'naranja' : 'gris');
export const GESTION_TXT: Record<string, string> = { APROBADA: 'Aprobada', RECHAZADA: 'Rechazada', PENDIENTE: 'Pendiente de aprobación', NO_REGISTRADA: 'Lote validado' };

export function Modal({ titulo, onClose, children, ancho = 'max-w-lg' }: { titulo: string; onClose: () => void; children: ReactNode; ancho?: string }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={titulo} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`card max-h-[90vh] w-full overflow-auto ${ancho}`}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">{titulo}</h2>
          <button className="btn !min-h-0 !px-2 !py-0.5" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirmar({ titulo, texto, ok, peligro, onOk, onCancel, children }: { titulo: string; texto: ReactNode; ok: string; peligro?: boolean; onOk: () => void; onCancel: () => void; children?: ReactNode }) {
  return (
    <Modal titulo={titulo} onClose={onCancel}>
      <div className="space-y-3 text-sm text-slate-300">
        <div>{texto}</div>
        {children}
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn" onClick={onCancel}>
            Cancelar
          </button>
          <button className={`btn ${peligro ? 'btn-peligro' : 'btn-primary'}`} onClick={onOk}>
            {ok}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function Toasts() {
  const { toasts, quitar } = useStore();
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-80 max-w-[90vw] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`rounded-xl border p-3 text-sm shadow-xl ${t.tipo === 'ok' ? 'border-emerald-600 bg-emerald-950/90 text-emerald-100' : t.tipo === 'error' ? 'border-red-600 bg-red-950/90 text-red-100' : 'border-sky-600 bg-sky-950/90 text-sky-100'}`}>
          <div className="flex justify-between gap-2">
            <span>{t.texto}</span>
            <button onClick={() => quitar(t.id)} aria-label="Cerrar aviso">
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export const Campo = ({ etiqueta, children }: { etiqueta: string; children: ReactNode }) => (
  <label className="block">
    <span className="label">{etiqueta}</span>
    {children}
  </label>
);

export function errorTexto(e: unknown): string {
  const x = e as ApiError;
  return x?.message ?? 'Ocurrió un error inesperado.';
}
