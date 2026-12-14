# Variables de entorno

## Backend
| Variable | Valores / defecto | Descripción |
| --- | --- | --- |
| `APP_ENV` | `local` (def.) \| `aws` | `aws` desactiva los usuarios de desarrollo y lee claims de Cognito. |
| `DATABASE_PROVIDER` | `local` \| `dynamodb` | Adaptador de base de datos. |
| `STORAGE_PROVIDER` | `local` \| `s3` | Adaptador de evidencias. |
| `WORKFLOW_PROVIDER` | `local` \| `stepfunctions` | Motor de rescate. |
| `TABLE_SOLICITUDES`, `TABLE_HISTORIAL`, `TABLE_INCIDENTES`, `TABLE_PLANES`, `TABLE_APROBACIONES`, `TABLE_CONFIGURACION` | — | Nombres de tabla (obligatorias con `dynamodb`). |
| `BUCKET_BOVEDA`, `BUCKET_OPERATIVO` | — | Buckets (obligatorias con `s3`). |
| `STATE_MACHINE_ARN` | — | Obligatoria con `stepfunctions`. |
| `UMBRAL_ELIMINACIONES` | 3 | Eliminaciones no autorizadas distintas para un incidente ALTA. |
| `VENTANA_SEGUNDOS` | 30 | Ventana fija de la regla. |
| `DATA_DIR` | `./data-local` | Solo local. |
| `PORT` | 8787 | Solo servidor local. |

## Frontend (públicas: quedan en el paquete)
`VITE_API_URL` · `VITE_AUTH_PROVIDER` (`local`\|`cognito`) · `VITE_COGNITO_DOMAIN` · `VITE_COGNITO_CLIENT_ID`.

## Parámetros de la plantilla
`Runtime` (nodejs22.x) · `CognitoDomainPrefix` · `BranchName` · `LogRetentionDays` · `UmbralEliminaciones` · `VentanaSegundos` · `BovedaRetencionDias`.

Las credenciales de AWS **nunca** se definen aquí: las aporta tu perfil de AWS CLI o el rol de ejecución de cada Lambda.
