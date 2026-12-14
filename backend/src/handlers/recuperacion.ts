import { construirContexto } from '../context';
import type { Ctx } from '../ports';
import { aplicarPlan } from '../services/recuperacion';

let ctx: Ctx | undefined;

/** Tarea interna de Step Functions: sin URL pública. Recibe una referencia plan+revisión, nunca instrucciones. */
export const handler = async (event: { planId: string; revision: number }) => {
  ctx ??= construirContexto();
  return aplicarPlan(ctx, event.planId, event.revision);
};
