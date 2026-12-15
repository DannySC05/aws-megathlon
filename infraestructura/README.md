# Infraestructura

`template.yaml` (SAM/CloudFormation, `us-east-1`) define toda la arquitectura v5.1: DynamoDB ×6, S3 ×2 (bóveda con Object Lock), Cognito (pool, cliente público con login propio y PKCE, dominio, 3 grupos), API Gateway HTTP API con autorizador JWT, 6 Lambdas con rol propio, mapeo de Streams con reintentos acotados y destino de fallos en S3, Step Functions Standard, tema de Amazon SNS para alertas, alarmas de CloudWatch y Amplify Hosting.

```powershell
cfn-lint template.yaml                   # validación estática (pip install cfn-lint)
..\scripts\desplegar.ps1 -AwsProfile <tu-perfil>
```

Estado: **desplegada en `us-east-1`** (pila `northpole-megathlon`, app en https://main.d2iylwvw99kyjf.amplifyapp.com). La plantilla se valida con cfn-lint y una prueba comprueba que publica exactamente las rutas del router (`backend/test/infraestructura.test.ts`). Parámetro `CorreoAlertas`: correo que recibe las alertas de SNS.

Notas:

- Las tablas `Solicitudes` e `Historial` y el bucket de la bóveda tienen `DeletionPolicy: Retain`; al borrar la pila hay que vaciarlos/eliminarlos a mano (la retención Object Lock GOVERNANCE de 7 días puede requerir el permiso `s3:BypassGovernanceRetention`).
- El bucket de artefactos de `desplegar.ps1` (`northpole-artefactos-<cuenta>-<region>`) no pertenece a la pila.
- No se crea VPC, EC2, SNS ni Scheduler.
