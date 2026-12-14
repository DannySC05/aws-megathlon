import { CondFailed, type Cond, type Ctx, type Item } from '../ports';
import { iso } from './common';
import { cargarPlanAprobado, planPk } from './rescate-comun';

/** Condiciones sobre los VALORES observados (no solo la versión): una escritura directa puede no incrementarla. */
function condicionesObservado(obs: Item): Cond[] {
  return [
    { kind: 'eq', field: 'version', value: obs.version },
    ...Object.entries(obs.payload as Record<string, unknown>).map(([f, v]) => ({ kind: 'eq', field: `payload.${f}`, value: v }) as Cond),
    { kind: 'eq', field: 'gestion.aprobacion', value: obs.gestion?.aprobacion },
  ];
}

/**
 * Etapa 1 del workflow. Carga el plan y su aprobación, comprueba la huella y aplica por registro
 * una transacción {Solicitudes condicionada + recibo en Planes}. Reintentar reutiliza los recibos.
 */
export async function aplicarPlan(ctx: Ctx, planId: string, revision: number) {
  const { rev } = await cargarPlanAprobado(ctx, planId, revision);
  const planes = ctx.db.table('planes');
  const pk = planPk(planId);
  const execSk = `EXEC#r${revision}`;
  const previo = await planes.get(pk, execSk);
  const inicio = previo?.iniciado_en ?? iso(ctx);
  await planes.put({ pk, sk: execSk, estado: 'EN_CURSO', iniciado_en: inicio });
  const head = await planes.get(pk, 'HEAD');
  if (head) await planes.put({ ...head, estado: 'EN_EJECUCION' });
  const operacion = `RESCATE:${planId}:r${revision}`;
  const resumen: Record<string, number> = {};

  for (const a of rev.acciones as any[]) {
    const recSk = `REC#r${revision}#${a.id}`;
    const base = { pk, sk: recSk, registro: a.id, ts: iso(ctx), operacion_id: operacion };
    if (await planes.get(pk, recSk)) continue; // idempotente
    const marcar = async (resultado: string, motivo?: string) => {
      try {
        await planes.put({ ...base, resultado, motivo }, [{ kind: 'absent' }]);
      } catch (e) {
        if (!(e instanceof CondFailed)) throw e;
      }
      resumen[resultado] = (resumen[resultado] ?? 0) + 1;
    };
    if (a.accion === 'SIN_CAMBIOS') {
      await marcar('SIN_CAMBIOS', a.motivo);
      continue;
    }
    if (a.accion === 'CONFLICTO' || a.accion === 'SIN_FUENTE') {
      await marcar(a.accion, a.motivo);
      continue;
    }
    const ahora = iso(ctx);
    const objetivo = a.objetivo as Item;
    const nuevo: Item = {
      ...objetivo,
      pk: a.id,
      sk: 'A',
      version: a.accion === 'RESTAURAR' ? (a.observado.version as number) + 1 : 1,
      actualizado_por: 'ESCUDO',
      actualizado_en: ahora,
      operacion_id: operacion,
    };
    const cond: Cond[] = a.accion === 'RECREAR' ? [{ kind: 'absent' }] : condicionesObservado(a.observado);
    const resultado = a.accion === 'RECREAR' ? 'RECREADA' : 'RESTAURADA';
    try {
      await ctx.db.transact([
        { t: 'solicitudes', op: 'put', item: nuevo, cond },
        { t: 'planes', op: 'put', item: { ...base, resultado, ts: ahora }, cond: [{ kind: 'absent' }] },
      ]);
      resumen[resultado] = (resumen[resultado] ?? 0) + 1;
    } catch (e) {
      if (!(e instanceof CondFailed)) throw e;
      if (await planes.get(pk, recSk)) continue; // otro intento ya dejó el recibo
      await marcar('CONFLICTO', a.accion === 'RECREAR' ? 'La clave reapareció después de preparar el plan; no se reemplazó.' : 'El registro cambió después de preparar el plan; se conservó su estado actual.');
    }
  }
  await planes.put({ pk, sk: execSk, estado: 'APLICADO', iniciado_en: inicio, aplicado_en: iso(ctx) });
  return { planId, revision, resumen };
}
