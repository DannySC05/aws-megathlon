import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LocalEvidence } from '../src/adapters/local-evidence';
import { LocalWorkflow } from '../src/adapters/local-workflow';
import { MemoryDb } from '../src/adapters/memory-db';
import { USUARIOS_DEV } from '../src/auth';
import { conectarStreamLocal } from '../src/context';
import type { Ctx } from '../src/ports';
import { importarDataset } from '../src/services/importacion';
import * as admin from '../src/services/admin';
import * as autoproteccion from '../src/services/autoproteccion';
import * as ops from '../src/services/ops';

export const CSV = join(__dirname, '..', '..', 'datos', 'dataset_navidad_2026.csv');
export const santa = USUARIOS_DEV.santa;
export const supervisor = USUARIOS_DEV.supervisor;
export const operador = USUARIOS_DEV.operador;

export function crearCtx() {
  const reloj = { t: Date.parse('2026-12-14T15:00:00.000Z') };
  const wf = new LocalWorkflow();
  let n = 0;
  const db = new MemoryDb();
  const ctx: Ctx = {
    db,
    evidence: new LocalEvidence(),
    workflow: wf,
    cfg: { entorno: 'local', umbralEliminaciones: 3, ventanaSegundos: 30 },
    now: () => new Date(reloj.t),
    uuid: () => `${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000`,
  };
  wf.ctx = ctx;
  const stream = conectarStreamLocal(ctx);
  const avanzar = (s: number) => (reloj.t += s * 1000);
  return { ctx, db, wf, stream, reloj, avanzar };
}

/** Entorno listo: CSV cargado, lote validado por Santa y modo NORMAL. */
export async function entornoNormal(auto: { contener: boolean; recuperar: boolean } = { contener: false, recuperar: false }) {
  const e = crearCtx();
  const r = await importarDataset(e.ctx, readFileSync(CSV));
  if (!r.ok) throw new Error('importación falló');
  await e.stream.drenar();
  await admin.validarLote(e.ctx, santa);
  await admin.cambiarModo(e.ctx, santa, { modo: 'NORMAL', motivo: 'Lote validado en pruebas', revision_esperada: 1 });
  await autoproteccion.cambiarAuto(e.ctx, santa, auto);
  return e;
}

export const primeros = async (ctx: Ctx, n: number, filtro?: (s: any) => boolean) =>
  ((await ctx.db.table('solicitudes').scan()) as any[]).filter(filtro ?? (() => true)).sort((a, b) => (a.pk < b.pk ? -1 : 1)).slice(0, n);

export { admin, ops };
