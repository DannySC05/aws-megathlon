# Arquitectura AWS (v5, `us-east-1`)

Definida en `infraestructura/template.yaml`.

| Recurso | Configuración relevante |
| --- | --- |
| Amplify Hosting | App sin repositorio + rama `main`; reglas SPA (`/index.html`, 200); despliegue manual por zip. |
| Cognito | User Pool (solo alta por administrador, correo como usuario, contraseña ≥ 12), cliente **público** sin secreto, `code` + PKCE, scopes `openid email profile`, 3 grupos con precedencia SANTA < SUPERVISOR < OPERADOR. |
| API Gateway HTTP API | Autorizador JWT (issuer = pool, audience = client id; los *access tokens* llevan `client_id`), CORS limitado a la URL de Amplify y `localhost:5173`, *throttling* 100 rps / burst 50, logs de acceso. |
| Lambdas (arm64, Node 22) | `operaciones`, `administracion`, `planes`, `verificacion` (HTTP); `captura` (Streams); `recuperacion` (solo Step Functions). |
| DynamoDB (on-demand, SSE) | `Solicitudes` (Streams NEW_AND_OLD_IMAGES, PITR), `Historial` (PITR), `Incidentes`, `Planes`, `Aprobaciones`, `Configuracion`. Claves `pk`/`sk` de texto. |
| S3 | `Bóveda`: versionado + Object Lock GOVERNANCE (7 días por defecto), SSE-S3, sin acceso público, solo TLS. `Operativo`: versionado, reportes, integridad y destino de fallos del stream. |
| Event source mapping | TRIM_HORIZON, lote 25, `BisectBatchOnFunctionError`, 5 reintentos, edad máx. 24 h, `ReportBatchItemFailures`, **OnFailure → bucket operativo**. |
| Step Functions Standard | Aplicar → Verificar → Reportar; 3 reintentos con *backoff*; logs de errores. |
| CloudWatch | Alarmas: errores de captura, `IteratorAge` > 60 s, rescate fallido, 5xx de la API. (No se crea SNS: las alarmas se ven en la consola.) |

## Límites de permisos por función (resumen)
| Lambda | DynamoDB | S3 | Otros |
| --- | --- | --- | --- |
| operaciones | Solicitudes RW · Configuración R(+ConditionCheck) · Historial/Aprobaciones R | — | — |
| administracion | Solicitudes/Aprobaciones/Configuración RW · Historial/Planes R | Bóveda `GetObject` | `states:StartExecution` (solo su máquina) |
| planes | Incidentes/Planes RW · resto R | Bóveda `GetObject` | — |
| verificacion | Planes RW · resto R | Bóveda `GetObject` · Operativo `Put/Get` | — |
| captura | Historial/Incidentes RW · Aprobaciones R · lectura del stream | Bóveda y Operativo `PutObject` | — |
| recuperacion | Planes RW · Solicitudes Get/Put · Aprobaciones R | — | invocable solo por la máquina de estados |

Ninguna Lambda tiene `s3:DeleteObject`, `s3:PutObjectRetention`, `s3:BypassGovernanceRetention` ni permisos sobre IAM.

## Lo que la plantilla **no** garantiza
- Object Lock GOVERNANCE puede saltarse con `s3:BypassGovernanceRetention`; no es WORM absoluto (COMPLIANCE sería irreversible durante la retención y no conviene en un entorno de pruebas).
- El *scan* y los índices son suficientes para 1.000 registros.
