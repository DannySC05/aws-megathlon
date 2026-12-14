import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { autenticar } from '../auth';
import { construirContexto } from '../context';
import { AppError } from '../domain/errors';
import { buscarRuta, cuerpoError, type Grupo } from '../router';
import type { Ctx } from '../ports';

let ctx: Ctx | undefined;

/** Fábrica de handlers HTTP: cada Lambda atiende únicamente las rutas de su grupo (defensa en profundidad). */
export function crearHandlerHttp(grupo: Grupo) {
  return async (event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> => {
    const h = { 'content-type': 'application/json' };
    try {
      ctx ??= construirContexto();
      const encontrada = buscarRuta(event.requestContext.http.method, event.rawPath, grupo);
      if (!encontrada) throw new AppError(404, 'RUTA_NO_ENCONTRADA', 'Ruta no encontrada.');
      const u = autenticar({ entorno: ctx.cfg.entorno, claims: event.requestContext.authorizer?.jwt?.claims as any, authorization: event.headers?.authorization });
      let body: unknown;
      if (event.body) {
        try {
          body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body);
        } catch {
          throw new AppError(400, 'JSON_INVALIDO', 'El cuerpo no es JSON válido.');
        }
      }
      const out = await encontrada.ruta.handler(ctx, u, { params: encontrada.params, query: (event.queryStringParameters ?? {}) as Record<string, string>, body: body ?? {} });
      return { statusCode: 200, headers: h, body: JSON.stringify(out ?? null) };
    } catch (e) {
      const { status, body } = cuerpoError(e);
      return { statusCode: status, headers: h, body: JSON.stringify(body) };
    }
  };
}
