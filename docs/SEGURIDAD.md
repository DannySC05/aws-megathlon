# Seguridad

## Credenciales y secretos
- El repositorio no contiene credenciales; `.gitignore` excluye `.env*`, `data-local/`, `node_modules/`, artefactos de despliegue y `salidas.json`.
- La SPA solo recibe `VITE_API_URL`, dominio y *client id* de Cognito (**públicos por diseño**). No incluye claves de AWS ni usa el SDK.
- Los scripts usan **tu** perfil de AWS CLI. `crear-usuarios-demo.ps1` pide la contraseña como `SecureString` y no la guarda ni la imprime.

## Identidad y autorización
- Cognito *Authorization Code + PKCE* con cliente público; tokens en `sessionStorage` (se pierden al cerrar la pestaña). El `state` se verifica.
- API Gateway valida el JWT; la Lambda exige `token_use = access`, lee `cognito:groups` y aplica la matriz de permisos (`GET /permisos`). Un usuario sin grupo recibe 403.
- Cada Lambda atiende solo su grupo de rutas y tiene su propio rol de mínimo privilegio (ver `ARQUITECTURA_AWS.md`).
- Los usuarios de desarrollo (`Bearer dev:…`) **solo existen con `APP_ENV=local`**; en AWS se rechazan.

## Integridad
- Escrituras condicionadas (`version_esperada`, condiciones sobre valores observados); transacciones para escritura + aprobación/recibo/tombstone.
- Lote inicial: manifiesto SHA-256 por fila en la bóveda; Santa lo valida (conteos, unidades, distribución, hash por fila, captura de cada alta) antes de poder abrir el modo NORMAL.
- Bóveda: versionado + Object Lock GOVERNANCE; ninguna Lambda puede borrar ni cambiar la retención.
- Recuperación: aprobación ligada a la huella de la revisión exacta; recalcular crea otra revisión que exige nueva aprobación; reintentos idempotentes (nombre de ejecución y recibos); los conflictos se informan, no se sobrescriben.

## Qué NO se afirma
- El almacenamiento local (`LOCAL_SIMULADA`) **no** es Object Lock.
- GOVERNANCE no es inviolable para quien tenga `BypassGovernanceRetention`.
- La detección de sabotajes es una regla acotada, no un IDS. La interfaz lo indica y ofrece reporte manual.
- Las alarmas no notifican a nadie (no hay SNS): se consultan en CloudWatch.
- Una escritura directa a DynamoDB con permisos de administrador siempre es posible; el diseño la **detecta** y la **permite recuperar**, no la impide.
