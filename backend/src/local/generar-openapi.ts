import { mkdirSync, writeFileSync } from 'node:fs';
import { PREFIJO, RUTAS } from '../router';

/** Genera OpenAPI + docs/API.md desde la tabla de rutas: una sola fuente de verdad para el contrato. */
const paths: Record<string, any> = {};
for (const r of RUTAS) {
  const p = r.ruta.replace(/:(\w+)/g, '{$1}');
  (paths[p] ??= {})[r.metodo.toLowerCase()] = {
    summary: r.resumen,
    tags: [r.grupo],
    description: `Roles permitidos: ${r.roles}. Atendida por la Lambda "${r.grupo}".`,
    security: [{ bearer: [] }],
    parameters: [...r.ruta.matchAll(/:(\w+)/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } })),
    responses: { 200: { description: 'OK' }, 400: { description: 'Validación' }, 401: { description: 'No autenticado' }, 403: { description: 'Rol sin permiso' }, 409: { description: 'Conflicto / regla de negocio' }, 423: { description: 'Modo SEGURO' } },
  };
}
const spec = { openapi: '3.0.3', info: { title: 'Santa en la nube · API', version: '1.0.0' }, servers: [{ url: PREFIJO }], components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT (Cognito access token)' } } }, paths };
mkdirSync('../docs', { recursive: true });
writeFileSync('../docs/openapi.json', JSON.stringify(spec, null, 2));
const md = [
  '# API REST `/api/v1`',
  '',
  'Generado por `npm run docs:api` desde la tabla de rutas del backend (`backend/src/router.ts`). El contrato OpenAPI está en [`openapi.json`](openapi.json).',
  '',
  'Autenticación: `Authorization: Bearer <access token de Cognito>` (en local: `Bearer dev:<santa|supervisor|operador>`). Errores: `{ "error": { "codigo", "mensaje", "detalle" } }`.',
  '',
  '| Método | Ruta | Lambda | Roles | Descripción |',
  '| --- | --- | --- | --- | --- |',
  ...RUTAS.map((r) => `| ${r.metodo} | \`${PREFIJO}${r.ruta}\` | ${r.grupo} | ${r.roles} | ${r.resumen} |`),
  '',
  'Códigos: 400 validación · 401 sin sesión · 403 rol sin permiso · 404 no existe · 409 conflicto (versión, estado, decisión vigente, huella) · 423 modo SEGURO.',
  'Idempotencia: las operaciones sensibles se protegen con condiciones (`version_esperada`, clave de recibo `plan+registro+revisión`, nombre de ejecución determinista `rescate-<plan>-r<rev>`); repetir una petición no duplica efectos.',
].join('\n');
writeFileSync('../docs/API.md', md + '\n');
console.log('docs/openapi.json y docs/API.md generados');
