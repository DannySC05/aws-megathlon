# Backend

TypeScript (Node ≥ 22). La lógica de negocio no conoce a AWS: habla con **puertos** (`src/ports.ts`) y se conecta a un adaptador por variables de entorno.

```
src/
  domain/      tipos, reglas, hashes (SHA-256), errores, matriz de permisos
  services/    ops, admin, captura, planes, recuperacion, verificacion, importacion
  adapters/    memory-db · local-evidence · local-workflow   |   dynamo-db · s3-evidence · sfn-workflow
  handlers/    6 Lambdas (operaciones, administracion, planes, verificacion, captura, recuperacion)
  local/       servidor HTTP local (puerto 8787), importador CLI, generador OpenAPI
  router.ts    tabla única de rutas (fuente de la documentación OpenAPI, de la plantilla SAM y de los permisos por Lambda)
```

## Comandos

```sh
npm ci
npm run importar          # carga datos/dataset_navidad_2026.csv en el entorno local (repetible)
npm run dev               # API local en http://localhost:8787/api/v1 (Authorization: Bearer dev:santa|supervisor|operador)
npm test                  # vitest
npm run typecheck
npm run build:lambdas     # esbuild → ../infraestructura/build/<función>/index.mjs
npm run docs:api          # genera la documentación de la API (API.md y openapi.json en ../docs, solo local)
```

Variables: ver [`.env.example`](.env.example) (solo como referencia: el backend lee `process.env`, no carga archivos `.env`). En AWS las inyecta la plantilla SAM en cada Lambda.

## Decisiones que conviene conocer

- **Un solo punto de verdad para permisos:** `RUTAS` en `router.ts` define método, ruta, Lambda y roles. Cada Lambda HTTP solo atiende rutas de su grupo; una prueba comprueba que la plantilla SAM publica exactamente esas rutas.
- **Modo SEGURO/NORMAL:** se aplica de forma transaccional (`ConditionCheck` sobre `MODO/A`) en cada escritura de la app. Las recuperaciones no dependen de él.
- **Captura:** los cambios en Solicitudes llegan por Streams; un cambio es *autorizado* solo si trae `operacion_id` (`OP-`, `IMPORTACION:`, `RESCATE:`) y `version + 1`. ≥ 3 eliminaciones distintas no autorizadas en una ventana fija de 30 s ⇒ incidente ALTA. Es una regla, **no** un detector de todos los ataques (hay reporte manual).
- **Recuperación:** plan versionado → Santa aprueba revisión + huella → Step Functions aplica con condiciones sobre los valores observados; un cambio posterior legítimo se informa como *conflicto* y nunca se sobrescribe.
