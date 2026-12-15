/**
 * Puertos de infraestructura. La lógica de negocio solo conoce estas interfaces;
 * los adaptadores locales y los de AWS las implementan con el mismo contrato.
 */
export type Item = { pk: string; sk: string; [k: string]: any };

export type Cond = { kind: 'absent' } | { kind: 'present' } | { kind: 'eq'; field: string; value: unknown };

export type TableName = 'solicitudes' | 'historial' | 'incidentes' | 'planes' | 'aprobaciones' | 'configuracion';
export const TABLAS: TableName[] = ['solicitudes', 'historial', 'incidentes', 'planes', 'aprobaciones', 'configuracion'];

export class CondFailed extends Error {
  constructor(msg = 'Condición no satisfecha') {
    super(msg);
  }
}

export interface Table {
  get(pk: string, sk: string): Promise<Item | undefined>;
  put(item: Item, cond?: Cond[]): Promise<void>;
  delete(pk: string, sk: string, cond?: Cond[]): Promise<void>;
  query(pk: string, skPrefix?: string): Promise<Item[]>;
  scan(): Promise<Item[]>;
}

export interface TxOp {
  t: TableName;
  op: 'put' | 'delete' | 'check';
  item?: Item;
  key?: { pk: string; sk: string };
  cond?: Cond[];
}

export interface Db {
  table(n: TableName): Table;
  /** Transacción atómica: si cualquier condición falla lanza CondFailed y no se aplica nada. */
  transact(ops: TxOp[]): Promise<void>;
}

export type Bucket = 'boveda' | 'operativo';
export interface EvidenceRef {
  key: string;
  versionId: string;
}

export interface Evidence {
  /** Cada escritura crea una versión nueva; nunca sobrescribe una versión existente. */
  putJson(bucket: Bucket, key: string, body: unknown): Promise<EvidenceRef>;
  getJson<T = unknown>(bucket: Bucket, ref: { key: string; versionId?: string }): Promise<T | undefined>;
  readonly proteccion: 'LOCAL_SIMULADA' | 'S3_OBJECT_LOCK';
}

export interface Workflow {
  /** Inicia el rescate con una identidad determinista; reintentar no crea otra ejecución. */
  start(name: string, input: { planId: string; revision: number }): Promise<{ iniciado: boolean; existente?: boolean; ref?: string }>;
}

export interface AppConfig {
  entorno: 'local' | 'aws';
  umbralEliminaciones: number;
  ventanaSegundos: number;
}

/** Aviso a personas (correo vía Amazon SNS en AWS; consola en local). Un fallo al avisar nunca detiene la captura. */
export interface Notificador {
  publicar(n: { asunto: string; mensaje: string; criticidad: string }): Promise<void>;
}

export interface Ctx {
  db: Db;
  evidence: Evidence;
  workflow: Workflow;
  notificador?: Notificador;
  cfg: AppConfig;
  now(): Date;
  uuid(): string;
}

/** Evento normalizado de captura (independiente del formato de DynamoDB Streams). */
export interface EventoCambio {
  eventId: string;
  kind: 'INSERT' | 'MODIFY' | 'REMOVE';
  id: string;
  ts: string; // ISO
  antes?: Item;
  despues?: Item;
}
