# Pruebas

| Capa | Comando | Cobertura |
| --- | --- | --- |
| Backend | `cd backend; npm test` | Dominio (reglas, hash, permisos) · importación del CSV (1.000/1.188, rechazos) · operaciones (estados, versiones, modo) · captura y detección · rescate (plan, huella, conflictos, idempotencia) · contrato de API/OpenAPI · plantilla SAM ↔ rutas. **52 pasan, 3 omitidas.** |
| Tipos | `npm run typecheck` | `tsc --noEmit` en backend; `npm run build` en frontend. |
| Plantilla | `cfn-lint infraestructura/template.yaml` | Validación estática. |
| Bundles | `npm run build:lambdas` | Las 6 Lambdas compilan; el bundle de `planes` se ejecutó con eventos HTTP de prueba (403 para Operador, 404 fuera de su grupo). |
| Manual (local) | ver `DESPLIEGUE_LOCAL.md` | Flujo completo con la interfaz en navegador. |

## Qué no está probado
- Las 3 pruebas de contrato de `DynamoDb` (requieren DynamoDB Local).
- Todo lo que depende de servicios reales: Cognito, API Gateway, Streams, Object Lock, Step Functions, Amplify. Se prueban tras el despliegue (ver `DESPLIEGUE_AWS.md`).
- Accesibilidad y rendimiento con navegador real más allá de la revisión visual del dashboard.
