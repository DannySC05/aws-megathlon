import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DynamoDb } from './adapters/dynamo-db';
import { LocalEvidence } from './adapters/local-evidence';
import { LocalWorkflow } from './adapters/local-workflow';
import { MemoryDb } from './adapters/memory-db';
import { S3Evidence } from './adapters/s3-evidence';
import { SfnWorkflow } from './adapters/sfn-workflow';
import { ConsolaNotificador, SnsNotificador } from './adapters/sns-notificador';
import type { AppConfig, Ctx, Db, Evidence, EventoCambio, Workflow } from './ports';
import { procesarEvento } from './services/captura';
import { autoRecuperar } from './services/autoproteccion';

type Env = Record<string, string | undefined>;

export function leerConfig(env: Env): AppConfig {
  return {
    entorno: env.APP_ENV === 'aws' ? 'aws' : 'local',
    umbralEliminaciones: Number(env.UMBRAL_ELIMINACIONES ?? 3),
    ventanaSegundos: Number(env.VENTANA_SEGUNDOS ?? 30),
  };
}

const requerido = (env: Env, k: string) => {
  const v = env[k];
  if (!v) throw new Error(`Falta la variable de entorno ${k}`);
  return v;
};

/** Selecciona los adaptadores por variables de entorno (DATABASE_PROVIDER, STORAGE_PROVIDER, WORKFLOW_PROVIDER). */
export function construirContexto(env: Env = process.env): Ctx {
  const cfg = leerConfig(env);
  const dataDir = env.DATA_DIR ?? join(process.cwd(), 'data-local');
  let db: Db;
  let evidence: Evidence;
  let workflow: Workflow;
  const local = new LocalWorkflow();

  if ((env.DATABASE_PROVIDER ?? 'local') === 'dynamodb')
    db = new DynamoDb({
      solicitudes: requerido(env, 'TABLE_SOLICITUDES'),
      historial: requerido(env, 'TABLE_HISTORIAL'),
      incidentes: requerido(env, 'TABLE_INCIDENTES'),
      planes: requerido(env, 'TABLE_PLANES'),
      aprobaciones: requerido(env, 'TABLE_APROBACIONES'),
      configuracion: requerido(env, 'TABLE_CONFIGURACION'),
    });
  else db = new MemoryDb(join(dataDir, 'db.json'));

  evidence =
    (env.STORAGE_PROVIDER ?? 'local') === 's3'
      ? new S3Evidence({ boveda: requerido(env, 'BUCKET_BOVEDA'), operativo: requerido(env, 'BUCKET_OPERATIVO') })
      : new LocalEvidence(join(dataDir, 'evidencias'));

  workflow = (env.WORKFLOW_PROVIDER ?? 'local') === 'stepfunctions' ? new SfnWorkflow(requerido(env, 'STATE_MACHINE_ARN')) : local;

  const notificador = env.TOPIC_INCIDENTES ? new SnsNotificador(env.TOPIC_INCIDENTES) : cfg.entorno === 'local' ? new ConsolaNotificador() : undefined;
  const ctx: Ctx = { db, evidence, workflow, notificador, cfg, now: () => new Date(), uuid: () => randomUUID() };
  local.ctx = ctx;
  return ctx;
}

/** EVENT_PROVIDER=local: emula DynamoDB Streams sobre MemoryDb (cola secuencial, mismo servicio de captura). */
export function conectarStreamLocal(ctx: Ctx) {
  if (!(ctx.db instanceof MemoryDb)) throw new Error('El stream local solo aplica a MemoryDb.');
  let cola: Promise<unknown> = Promise.resolve();
  let n = 0;
  ctx.db.onChange((t, kind, antes, despues) => {
    if (t !== 'solicitudes') return;
    const ev: EventoCambio = {
      eventId: String(++n).padStart(12, '0') + '-' + ctx.uuid().slice(0, 8),
      kind,
      id: (antes ?? despues)!.pk,
      ts: ctx.now().toISOString(),
      antes,
      despues,
    };
    cola = cola.then(async () => {
      const r = await procesarEvento(ctx, ev);
      if (r.eliminadaSinAutorizacion) await autoRecuperar(ctx, [ev.id]);
    }).catch((e) => console.error('[stream local] fallo de captura', e));
  });
  return { drenar: async () => { await cola; } };
}
