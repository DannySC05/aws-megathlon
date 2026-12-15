import type { Estado } from './lib/format';

export interface Payload {
  nombre: string;
  apellido: string;
  edad: number;
  pais: string;
  ciudad: string;
  regalo: string;
  cantidad: number;
  fecha_solicitud: string;
  estado_entrega: Estado;
}
export interface Solicitud {
  id_solicitud: string;
  payload: Payload;
  gestion: { aprobacion: string; lote_id?: string };
  gestion_efectiva?: 'APROBADA' | 'RECHAZADA' | 'PENDIENTE' | 'NO_REGISTRADA';
  version: number;
  origen: string;
  actualizado_por: string;
  actualizado_en: string;
  operacion_id: string;
  schemaVersion: number;
}
export interface Lista {
  items: Solicitud[];
  total: number;
  page: number;
  pageSize: number;
}
export interface DashOp {
  observado_en: string;
  total: number;
  unidades: number;
  por_estado: Record<Estado, number>;
  unidades_por_estado: Record<Estado, number>;
  entregado_pct: number;
  por_pais: { pais: string; solicitudes: number; unidades: number }[];
  evolucion: { fecha: string; solicitudes: number }[];
}
export interface Incidente {
  id: string;
  numero: number;
  tipo: string;
  criticidad: 'BAJA' | 'MEDIA' | 'ALTA';
  motivo: string;
  regla: unknown;
  afectados: string[];
  creado_en: string;
  cobertura: string;
  estado: 'ABIERTO' | 'EN_RESCATE' | 'RESUELTO';
  planes: string[];
}
export interface Ataque { pais: string; ciudad: string; lat: number; lon: number; estado: 'ABIERTO' | 'EN_RESCATE' | 'RESUELTO'; tipo: string; registros: number; incidentes: number[] }
export interface Autoproteccion { contener: boolean; recuperar: boolean; umbral: number | null; ventana: number | null; revision: number; actor: string | null; ts: string | null }
export interface Proteccion {
  autoproteccion: Autoproteccion;
  ataques: Ataque[];
  observado_en: string;
  captura: { estado: 'OPERATIVA' | 'PROCESANDO' | 'RETRASADA'; eventos: number; pendientes: number; atrasados: number };
  modo: string;
  proteccion_evidencias: 'LOCAL_SIMULADA' | 'S3_OBJECT_LOCK';
  lote_validado: boolean;
  incidentes: { abiertos: number; en_rescate: number; resueltos: number; total: number; ultimo: Incidente | null };
  rescates_en_curso: number;
  planes_pendientes: number;
  cambios_registrados: number;
  integridad: { ts: string; resumen: { coinciden: number; difieren: number; ausentes: number; fuente_faltante: number } } | null;
  actividad: { id: string; tipo: string; ts: string; autorizado: boolean; actor: string; cambios: Record<string, unknown> }[];
}
