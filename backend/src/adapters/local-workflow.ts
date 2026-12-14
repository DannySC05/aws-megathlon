import type { Ctx, Workflow } from '../ports';
import { aplicarPlan } from '../services/recuperacion';
import { guardarReporte, verificarPlan } from '../services/verificacion';

/** Emula Step Functions en local: aplicar → verificar → reportar, con nombre de ejecución determinista. */
export class LocalWorkflow implements Workflow {
  private ejecuciones = new Map<string, Promise<unknown>>();
  ctx!: Ctx;

  async start(name: string, input: { planId: string; revision: number }) {
    if (this.ejecuciones.has(name)) return { iniciado: false, existente: true };
    const p = (async () => {
      await aplicarPlan(this.ctx, input.planId, input.revision);
      await verificarPlan(this.ctx, input.planId, input.revision);
      await guardarReporte(this.ctx, input.planId, input.revision);
    })().catch((e) => console.error(`[workflow local] ${name} falló:`, e));
    this.ejecuciones.set(name, p);
    return { iniciado: true, ref: `local:${name}` };
  }

  /** Pruebas: espera a que terminen las ejecuciones en curso. */
  async esperar() {
    await Promise.all(this.ejecuciones.values());
  }
}
