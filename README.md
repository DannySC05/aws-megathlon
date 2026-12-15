# NORTH POLE · Delivery Center — AWS Megathlon

Aplicación del taller de Santa para gestionar solicitudes de regalos y entregas, **registrar cada cambio**, **detectar sabotajes del Grinch**, **avisar a Santa por correo** y **recuperar** los registros afectados únicamente con su aprobación.

- **Aplicación desplegada:** https://main.d2iylwvw99kyjf.amplifyapp.com
- **API:** `https://go3gj6qpxh.execute-api.us-east-1.amazonaws.com/api/v1` (requiere token de Cognito)
- **Región:** `us-east-1` · infraestructura como código en [`infraestructura/template.yaml`](infraestructura/template.yaml)
- **Dataset oficial:** [`datos/dataset_navidad_2026.csv`](datos/dataset_navidad_2026.csv) — 1.000 solicitudes · 1.188 unidades · 12 países · 44 ciudades
- **Equipo:** Danny Cerda Icaza ([@DannySC05](https://github.com/DannySC05)) y Kenneth Salazar ([@Kennethsama2702](https://github.com/Kennethsama2702))

> Los usuarios de la aplicación (Santa, Elfo Supervisor y Elfo Operador) se crean en Amazon Cognito. Sus credenciales no están en el repositorio y se entregan aparte.

## Arquitectura

![Arquitectura serverless de NORTH POLE Delivery Center en AWS](arquitectura/arquitectura-aws.png)

**Cómo funciona (los números del diagrama):**

1. Santa y los elfos abren la web publicada en **AWS Amplify Hosting**.
2. Inician sesión con **Amazon Cognito**; su grupo (`SANTA`, `ELFO_SUPERVISOR`, `ELFO_OPERADOR`) define su rol.
3. La web llama a **API Gateway**, que valida el token JWT; cada **Lambda** vuelve a comprobar los permisos del rol.
4. Las Lambdas leen y escriben en **DynamoDB** con escrituras condicionadas y la "firma" de la app.
5. **DynamoDB Streams** entrega cada cambio de Solicitudes, venga de la app o de una escritura directa del Grinch.
6. La Lambda **Captura** lo anota en el historial, guarda la evidencia en la **bóveda S3 (Object Lock)**, detecta el sabotaje, abre el incidente con su criticidad y **avisa a Santa por correo con Amazon SNS**.
7. Santa revisa el plan de recuperación y aprueba la **revisión exacta** (número + huella SHA-256).
8. **Step Functions** aplica la recuperación con condiciones, verifica el resultado y deja un reporte en S3.

## Qué hace

| Rol (grupo de Cognito) | Puede |
| --- | --- |
| **Santa** (`SANTA`) | Todo: aprobar/rechazar, eliminar con motivo, validar el lote inicial, activar el modo seguro, ver incidentes, preparar y aprobar recuperaciones. |
| **Elfo Supervisor** (`ELFO_SUPERVISOR`) | Consultar, registrar, editar (solo con entrega *Pendiente*) y avanzar la preparación y entrega. |
| **Elfo Operador** (`ELFO_OPERADOR`) | Consultar y registrar solicitudes. |

**Pantallas:** Dashboard · Mapa mundial (globo 3D / mapa 2D, filtros por país y estado) · Solicitudes (filtros por país, estado de entrega y aprobación) · Entregas · Centro de seguridad · Recuperación · Historial de cambios · Usuarios y permisos · Configuración.

**Reglas clave**

- La lógica vive **solo en el backend**: la interfaz oculta lo que un rol no puede hacer, pero quien decide es el servidor (403 si no hay permiso).
- Cada cambio de la app lleva una **firma** (`operacion_id` + `version + 1`). DynamoDB Streams entrega **todo** cambio a la Lambda de captura, que lo anota en el historial, guarda la evidencia en una **bóveda S3 con Object Lock** y detecta escrituras sin firma:

  | Regla | Incidente |
  | --- | --- |
  | 3 o más eliminaciones no autorizadas en menos de 30 s (ventana deslizante) | **ALTA** · borrado masivo |
  | Modificación sin firma de la app | **MEDIA** |
  | Alta sin firma de la app | **BAJA** |
  | Reporte de Santa | criticidad elegida |

- Cada incidente nuevo se **envía por correo** (Amazon SNS) con su criticidad.
- Una recuperación **nunca arranca sola**: Santa aprueba una **revisión exacta** del plan (número + huella SHA-256). Step Functions aplica, verifica y genera un reporte, y nunca sobrescribe un cambio legítimo posterior (lo informa como conflicto).
- **Modo seguro:** bloquea las escrituras de la app durante un incidente. Las escrituras directas en DynamoDB no se pueden impedir desde la app: se detectan, se alertan y se recuperan.
- Solicitudes nuevas con IDs legibles (`APP-0001`…), planes `PLAN-0001`…, fecha en hora de Ecuador. Toda solicitud aparece en el mapa: catálogo de ciudades, centro de cualquier país del mundo o el punto marcado en el formulario.

## Servicios de AWS utilizados

| Servicio | Para qué |
| --- | --- |
| **AWS Amplify Hosting** | Publica la SPA React (despliegue manual por zip). |
| **Amazon Cognito** | Usuarios y grupos. Inicio de sesión con el formulario propio de la app (`USER_PASSWORD_AUTH`, la contraseña va solo a Cognito por HTTPS) o con el Hosted UI (*Authorization Code + PKCE*). Cliente público, sin secreto. |
| **Amazon API Gateway (HTTP API)** | API `/api/v1` con autorizador JWT de Cognito, CORS limitado a la app y *throttling*. |
| **AWS Lambda** (6) | `operaciones`, `administracion`, `planes`, `verificacion` (HTTP) · `captura` (DynamoDB Streams) · `recuperacion` (Step Functions). Un rol IAM por función, mínimo privilegio. |
| **Amazon DynamoDB** (6 tablas) | Solicitudes (Streams + PITR), Historial (PITR), Incidentes, Planes, Aprobaciones, Configuración. |
| **Amazon S3** (2 buckets) | **Bóveda** (versionado + Object Lock GOVERNANCE) y **operativo** (reportes, integridad, destino de fallos del stream). |
| **AWS Step Functions (Standard)** | Rescate: aplicar → verificar → reportar, con reintentos acotados y nombre de ejecución determinista. |
| **Amazon SNS** | Tema de alertas: cada incidente nuevo (ALTA/MEDIA/BAJA) y cada alarma de CloudWatch llegan por correo a Santa. |
| **Amazon CloudWatch** | Logs y alarmas: errores o atraso de la captura, rescate fallido, errores 5xx de la API. |
| **AWS IAM** | Un rol por función con los permisos mínimos; ninguna Lambda puede borrar evidencias ni cambiar su retención. |
| **AWS CloudFormation / SAM** | Toda la infraestructura como código en `infraestructura/template.yaml`. |

Fuera de alcance a propósito: VPC, EC2, EventBridge Scheduler y recuperación automática.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| [`frontend/`](frontend/) | SPA React 19 + Vite 7 + TypeScript + Tailwind. Sin SDK ni credenciales de AWS. |
| [`backend/`](backend/) | Dominio, servicios, puertos y adaptadores (local y AWS), handlers Lambda, servidor local y pruebas. |
| [`infraestructura/`](infraestructura/) | Plantilla SAM/CloudFormation (`us-east-1`). |
| [`scripts/`](scripts/) | PowerShell: verificar entorno, desplegar, crear usuarios, cargar datos, publicar la web y simular al Grinch. |
| [`datos/`](datos/) | CSV oficial. |
| [`arquitectura/`](arquitectura/) | Diagrama de la arquitectura en AWS. |

## Ejecutar en local (sin AWS)

```powershell
cd backend;  npm ci; npm run importar; npm run dev     # API en http://localhost:8787 (datos en backend/data-local, ignorado por git)
cd ..\frontend; npm ci; npm run dev                      # http://localhost:5173 → entrar como Santa, Supervisor u Operador
```

El modo local usa la misma lógica con adaptadores de archivo (`LOCAL_SIMULADA`). Es una simulación para desarrollo: **no equivale** a S3 Object Lock ni a DynamoDB Streams.

## Desplegar en AWS

Requisitos: AWS CLI v2 con una sesión válida en `us-east-1`, permisos para crear roles IAM, Node ≥ 22 y PowerShell.

```powershell
.\scripts\verificar-entorno.ps1   -AwsProfile <perfil>
.\scripts\desplegar.ps1           -AwsProfile <perfil> -CorreoAlertas <correo-real>   # SNS: confirmar el correo de AWS una vez
.\scripts\crear-usuarios-demo.ps1 -AwsProfile <perfil>
.\scripts\cargar-datos.ps1        -AwsProfile <perfil>                                # CSV → DynamoDB + bóveda (repetible, no duplica)
.\scripts\publicar-frontend.ps1   -AwsProfile <perfil>                                # imprime la URL de la app
```

El orden importa: la pila (con Streams y la captura) debe existir **antes** de cargar los datos. Después, Santa entra en *Centro de seguridad → Validar lote inicial → Volver a modo normal*.

**Simular al Grinch** (escritura directa en DynamoDB, sin pasar por la app):

```powershell
.\scripts\simular-sabotaje.ps1 -AwsProfile <perfil> -Accion eliminar  -Ids NAV-0031,NAV-0032,NAV-0033 -Confirmar   # incidente ALTA + correo
.\scripts\simular-sabotaje.ps1 -AwsProfile <perfil> -Accion modificar -Ids NAV-0040 -Confirmar                    # incidente MEDIA + correo
```

**Limpieza:** al borrar la pila, las tablas Solicitudes e Historial y la bóveda se conservan (`Retain`) y se eliminan a mano. La bóveda puede exigir esperar los 7 días de retención.

## Pruebas

```powershell
cd backend;  npm test          # 73 pruebas (3 de contrato con DynamoDB Local se omiten sin DYNAMODB_ENDPOINT)
cd frontend; npm run build     # tsc + vite build
cfn-lint infraestructura/template.yaml
```

Cubren reglas de negocio y permisos, importación del CSV (1.000/1.188), captura y detección (incluida la ventana deslizante), alertas SNS, rescate (huella, conflictos, idempotencia), IDs y ubicaciones, contrato de la API y concordancia de la plantilla con las rutas.

## Flujo de trabajo en Git

`main` es la versión estable. El trabajo se integra en `develop` mediante ramas `feature/*` y *pull requests*: `feature/backend-dominio`, `feature/importacion-datos`, `feature/backend-servicios`, `feature/backend-api-lambdas`, `feature/backend-pruebas`, `feature/api-permisos`, `feature/frontend-base`, `feature/infraestructura-aws`, `feature/documentacion`.

## Seguridad en una frase

Sin credenciales en el repositorio ni en el paquete web; cliente de Cognito público; roles verificados en el servidor; escrituras condicionadas; evidencia inmutable en la bóveda; alertas por correo; recuperación siempre aprobada por Santa.
