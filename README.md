# NORTH POLE · Delivery Center — AWS Megathlon

Aplicación del taller de Santa para gestionar solicitudes de regalos y entregas, **registrar cada cambio**, **detectar sabotajes del Grinch** y **recuperar** los registros afectados únicamente con la aprobación de Santa.

- **Dataset oficial:** `datos/dataset_navidad_2026.csv` (1.000 solicitudes · 1.188 unidades · 12 países · 44 ciudades).
- **Autores:** Danny Cerda Icaza ([@DannySC05](https://github.com/DannySC05)) y Kenneth Salazar ([@Kennethsama2702](https://github.com/Kennethsama2702)).
- **URL de la aplicación desplegada:** se genera al ejecutar el despliegue (`FrontendUrl` en `infraestructura/salidas.json`). *Este repositorio no contiene ninguna URL desplegada hasta que se ejecute `scripts/desplegar.ps1` con una cuenta AWS propia.*

## Qué hace

| Rol (grupo de Cognito) | Puede |
| --- | --- |
| **Santa** (`SANTA`) | Todo: aprobar/rechazar, eliminar con motivo, validar el lote inicial, activar el modo seguro, ver incidentes, preparar y aprobar recuperaciones. |
| **Elfo Supervisor** (`ELFO_SUPERVISOR`) | Consultar, registrar, editar (solo entrega *Pendiente*) y avanzar la preparación/entrega. |
| **Elfo Operador** (`ELFO_OPERADOR`) | Consultar y registrar solicitudes. |

Pantallas: Dashboard · Mapa mundial (globo 3D / 2D) · Solicitudes · Entregas · Centro de seguridad · Recuperación · Historial de cambios · Usuarios y permisos · Configuración.

Reglas clave: la lógica vive **solo en el backend** (la interfaz oculta botones, el servidor decide); cada cambio queda en un libro de cambios con evidencia en una bóveda S3 con *Object Lock*; una recuperación nunca arranca sola, aprueba Santa una **revisión exacta** (número + huella SHA-256) y nunca se sobrescribe un cambio legítimo posterior (se informa como conflicto).

## Servicios de AWS utilizados

| Servicio | Para qué |
| --- | --- |
| **AWS Amplify Hosting** | Publica la SPA React (despliegue manual por zip). |
| **Amazon Cognito** | Usuarios y grupos; Hosted UI con *Authorization Code + PKCE* (cliente público, sin secreto). |
| **Amazon API Gateway (HTTP API)** | API `/api/v1` con autorizador JWT de Cognito, CORS acotado y *throttling*. |
| **AWS Lambda** (6) | `operaciones`, `administracion`, `planes`, `verificacion` (HTTP) · `captura` (stream) · `recuperacion` (workflow). Un rol IAM por función, mínimo privilegio. |
| **Amazon DynamoDB** (6 tablas) | Solicitudes (Streams + PITR), Historial (PITR), Incidentes, Planes, Aprobaciones, Configuración. |
| **Amazon S3** (2 buckets) | **Bóveda** (versionado + Object Lock GOVERNANCE) y **operativo** (reportes, integridad, destino de fallos del stream). |
| **AWS Step Functions (Standard)** | Rescate: aplicar → verificar → reportar, con reintentos acotados y nombre de ejecución determinista. |
| **Amazon CloudWatch** | Logs (retención configurable) y alarmas: errores/atraso de captura, rescate fallido, 5xx de la API. |
| **Amazon SNS** | Tema de alertas: cada incidente nuevo (con su criticidad ALTA/MEDIA/BAJA) y cada alarma de CloudWatch se envían por correo a Santa. |
| **AWS CloudFormation / SAM** | Toda la infraestructura como código en `infraestructura/template.yaml`. |

Fuera de alcance a propósito: VPC, EC2, EventBridge Scheduler y recuperación automática por política.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| [`frontend/`](frontend/) | SPA React 19 + Vite 7 + TypeScript + Tailwind. Sin SDK de AWS. |
| [`backend/`](backend/) | Dominio, servicios, puertos/adaptadores (local y AWS), handlers Lambda, servidor local, pruebas. |
| [`infraestructura/`](infraestructura/) | Plantilla SAM/CloudFormation (`us-east-1`). |
| [`scripts/`](scripts/) | PowerShell: verificar entorno, desplegar, cargar datos, crear usuarios demo, publicar el front, simular sabotaje. |
| [`datos/`](datos/) | CSV oficial. |
| [`docs/`](docs/) | Análisis, arquitectura, modelo de datos, seguridad, despliegues, migración, pruebas, variables, API. |

## Ejecutar en local (sin AWS)

```powershell
cd backend;  npm ci; npm run importar; npm run dev        # API en http://localhost:8787 (datos en backend/data-local, ignorado por git)
cd ..\frontend; npm ci; npm run dev                         # http://localhost:5173 → entra como Santa, Supervisor u Operador
```

El modo local usa los mismos servicios que AWS con adaptadores de memoria/archivo (`LOCAL_SIMULADA`). **Es una simulación para desarrollo: no equivale a S3 Object Lock ni a DynamoDB Streams.** Detalle en [`docs/DESPLIEGUE_LOCAL.md`](docs/DESPLIEGUE_LOCAL.md).

## Desplegar en AWS (tu cuenta, tu perfil)

```powershell
aws sso login --profile megathlon        # o el método que uses; el repositorio nunca guarda credenciales
.\scripts\verificar-entorno.ps1 -AwsProfile megathlon
.\scripts\desplegar.ps1 -AwsProfile megathlon -CorreoAlertas correo-real@ejemplo.com   # alertas de incidentes por SNS (confirmar el correo de AWS)
.\scripts\crear-usuarios-demo.ps1 -AwsProfile megathlon
.\scripts\cargar-datos.ps1 -AwsProfile megathlon
.\scripts\publicar-frontend.ps1 -AwsProfile megathlon
```

Pasos, permisos necesarios, validación y limpieza: [`docs/DESPLIEGUE_AWS.md`](docs/DESPLIEGUE_AWS.md).

## Pruebas

```powershell
cd backend;  npm test            # 52 pruebas (3 de contrato DynamoDB se omiten sin DYNAMODB_ENDPOINT)
cd frontend; npm run build       # tsc + vite
cfn-lint infraestructura/template.yaml
```

## Flujo de trabajo en Git

`main` queda estable; el trabajo se integra en `develop` mediante ramas `feature/*` y *pull requests*. Las ramas existentes: `feature/backend-dominio`, `feature/importacion-datos`, `feature/backend-servicios`, `feature/backend-api-lambdas`, `feature/backend-pruebas`, `feature/api-permisos`, `feature/frontend-base`, `feature/infraestructura-aws`, `feature/documentacion`.

## Seguridad en una frase

Sin credenciales en el repositorio ni en el paquete web; cliente de Cognito público con PKCE; roles verificados en servidor; escrituras condicionadas; evidencia inmutable en bóveda; recuperación siempre aprobada por Santa. Más en [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md).
