# Despliegue en AWS

> Estado: la plantilla está validada (cfn-lint + pruebas contra el router) pero **no se ha desplegado desde este repositorio**; requiere tu cuenta y tus credenciales. Nada de lo siguiente se ejecuta solo.

## Requisitos
- AWS CLI v2 con un perfil/sesión válida en `us-east-1` (`aws sts get-caller-identity`).
- Node ≥ 22, npm, PowerShell.
- Permisos suficientes para CloudFormation, IAM (roles), Lambda, API Gateway, DynamoDB, S3, Cognito, Step Functions, CloudWatch y Amplify. Si tu usuario no puede crear roles IAM, el despliegue fallará en `CAPABILITY_IAM`: pide a quien administre la cuenta que lo ejecute.
- Comprobar que `nodejs22.x` está disponible; si no, `-Runtime nodejs24.x`.

## Pasos
```powershell
.\scripts\verificar-entorno.ps1 -AwsProfile <perfil>
.\scripts\desplegar.ps1        -AwsProfile <perfil>   # empaqueta, sube, despliega; escribe infraestructura\salidas.json
.\scripts\crear-usuarios-demo.ps1 -AwsProfile <perfil>
.\scripts\cargar-datos.ps1     -AwsProfile <perfil>   # CSV → tablas + bóveda; espera a que la captura archive las 1.000 altas
.\scripts\publicar-frontend.ps1 -AwsProfile <perfil>  # imprime la URL de la aplicación
```
**Orden importante:** la pila (con Streams y la Lambda de captura) existe *antes* de cargar datos, para que cada alta quede registrada.

## Validación
1. Abre `FrontendUrl`, entra con el usuario de Santa (Cognito).
2. *Centro de seguridad*: captura OPERATIVA, evidencias **S3 Object Lock**, lote 1.000/1.188 → *Validar lote inicial* → modo NORMAL.
3. Con otro usuario (Operador) verifica que `/incidentes` devuelve 403.
4. Sabotaje: `.\scripts\simular-sabotaje.ps1 -Accion eliminar -Ids NAV-0002,NAV-0003,NAV-0004 -Confirmar` → incidente ALTA en segundos → plan → aprobación → reporte.
5. CloudWatch: logs de cada Lambda, ejecución en Step Functions, alarmas.

## Limpieza
Eliminar la pila no borra `Solicitudes`, `Historial` ni la bóveda (`Retain`). Vacía/elimina las tablas y los buckets a mano (la bóveda puede exigir `s3:BypassGovernanceRetention` durante 7 días) y borra el bucket `northpole-artefactos-…`. Elimina los usuarios de Cognito de demostración.

## Problemas frecuentes
| Síntoma | Causa probable |
| --- | --- |
| Login vuelve con error | La URL de la SPA no está en *CallbackURLs* (usa `FrontendUrl` o `http://localhost:5173/`). |
| 401 en todas las llamadas | Token expirado o cliente distinto al del autorizador. |
| 403 «no pertenece a ningún grupo» | El usuario no está en `SANTA`/`ELFO_*`. |
| Captura sin avanzar | Revisar logs de `…-captura`, alarma `IteratorAge` y el prefijo de fallos en el bucket operativo. |
