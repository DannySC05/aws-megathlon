export const ROLES = ['SANTA', 'ELFO_SUPERVISOR', 'ELFO_OPERADOR'] as const;
export type Rol = (typeof ROLES)[number];

export const ESTADOS = ['Pendiente', 'En preparacion', 'Listo para envio', 'Enviado', 'Entregado'] as const;
export type Estado = (typeof ESTADOS)[number];

export const CAMPOS_EDITABLES = ['nombre', 'apellido', 'edad', 'pais', 'ciudad', 'regalo', 'cantidad'] as const;
export type CampoEditable = (typeof CAMPOS_EDITABLES)[number];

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

export type Aprobacion = 'NO_REGISTRADA' | 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';

export interface Solicitud {
  pk: string; // id_solicitud
  sk: 'A';
  id_solicitud: string;
  schemaVersion: number;
  payload: Payload;
  gestion: { aprobacion: Aprobacion; lote_id?: string };
  version: number;
  origen: 'IMPORTACION' | 'APP';
  actualizado_por: string;
  actualizado_en: string;
  operacion_id: string;
}

export interface Usuario {
  sub: string;
  usuario: string;
  rol: Rol;
}

export type Criticidad = 'BAJA' | 'MEDIA' | 'ALTA';
