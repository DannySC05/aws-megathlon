import { create } from 'zustand';

export type Rol = 'SANTA' | 'ELFO_SUPERVISOR' | 'ELFO_OPERADOR';
export interface Usuario {
  sub: string;
  usuario: string;
  rol: Rol;
}
export interface Toast {
  id: number;
  tipo: 'ok' | 'error' | 'info';
  texto: string;
}

interface Estado {
  usuario: Usuario | null;
  setUsuario: (u: Usuario | null) => void;
  toasts: Toast[];
  avisar: (tipo: Toast['tipo'], texto: string) => void;
  quitar: (id: number) => void;
  incidentesAbiertos: number;
  setIncidentes: (n: number) => void;
}

let n = 0;
export const useStore = create<Estado>((set) => ({
  usuario: null,
  setUsuario: (usuario) => set({ usuario }),
  toasts: [],
  avisar: (tipo, texto) => {
    const id = ++n;
    set((s) => ({ toasts: [...s.toasts, { id, tipo, texto }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 6000);
  },
  quitar: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  incidentesAbiertos: 0,
  setIncidentes: (incidentesAbiertos) => set({ incidentesAbiertos }),
}));

export const esSanta = () => useStore.getState().usuario?.rol === 'SANTA';
