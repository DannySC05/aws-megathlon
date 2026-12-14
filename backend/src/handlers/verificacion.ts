import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import type { Ctx } from '../ports';
import { construirContexto } from '../context';
import { guardarReporte, verificarPlan } from '../services/verificacion';
import { crearHandlerHttp } from './http';

const http = crearHandlerHttp('verificacion');
let ctx: Ctx | undefined;

type Tarea = { etapa: 'verificar' | 'reportar'; planId: string; revision: number };

/** Atiende dos orígenes: tareas internas del workflow (etapa) y la comprobación manual de Santa (API). */
export const handler = async (event: Tarea | APIGatewayProxyEventV2WithJWTAuthorizer): Promise<unknown> => {
  if ('etapa' in event) {
    ctx ??= construirContexto();
    if (event.etapa === 'verificar') return verificarPlan(ctx, event.planId, event.revision);
    const r = await guardarReporte(ctx, event.planId, event.revision);
    return { reporte: r.ref ? 'DISPONIBLE' : 'PENDIENTE', ref: r.ref };
  }
  return http(event);
};
