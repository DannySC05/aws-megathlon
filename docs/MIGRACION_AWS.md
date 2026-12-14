# Migración de local a AWS

| Local | AWS | Qué cambia |
| --- | --- | --- |
| `MemoryDb` (JSON) | `DynamoDb` | `DATABASE_PROVIDER=dynamodb` + `TABLE_*`. Misma interfaz `Db`; `transact` pasa a `TransactWriteItems`. |
| `LocalEvidence` | `S3Evidence` | `STORAGE_PROVIDER=s3` + `BUCKET_*`. `putJson` devuelve `versionId` real. |
| `LocalWorkflow` | `SfnWorkflow` | `WORKFLOW_PROVIDER=stepfunctions` + `STATE_MACHINE_ARN`. |
| Stream emulado | DynamoDB Streams | Mismo `procesarEvento`; el handler solo normaliza el registro. |
| `Bearer dev:<usuario>` | JWT de Cognito | `APP_ENV=aws`; el rol sale de `cognito:groups`. |
| Vite `VITE_AUTH_PROVIDER=local` | `cognito` | Hosted UI + PKCE. |

El código de negocio (`domain/`, `services/`) no cambia. Lo que **sí** debe revalidarse al migrar: condiciones de DynamoDB (los 3 tests de contrato se ejecutan con `DYNAMODB_ENDPOINT` apuntando a DynamoDB Local), orden y reintentos de Streams, y Object Lock real.

Datos: `scripts/cargar-datos.ps1` reutiliza el mismo importador contra AWS; es repetible y no duplica.
