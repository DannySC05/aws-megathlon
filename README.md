# Santa en la nube · AWS Megathlon

Aplicación para gestionar solicitudes de regalos y entregas, registrar cambios y recuperar solicitudes con la aprobación de Santa.

La base web incluye el dashboard y el centro de rescate de Santa con datos de ejemplo. La autenticación, la API y la plantilla de despliegue están pendientes.

## Organización

| Carpeta | Responsabilidad |
| --- | --- |
| [frontend](frontend/) | SPA con React, Vite, TypeScript y Tailwind CSS para Amplify Hosting. |
| [backend](backend/) | Funciones Lambda en Node.js 24 y TypeScript. |
| [infraestructura](infraestructura/) | Recursos y permisos de AWS con SAM y CloudFormation en `us-east-1`. |
| [scripts](scripts/) | Comprobaciones locales del entorno. |

## Preparar el entorno

Instala Git, GitHub CLI, Node.js 24 con npm, AWS CLI y SAM CLI. Configura tu propia sesión de GitHub y tu perfil local de AWS. En PowerShell, sustituye `mi-perfil` por el nombre de ese perfil.

```powershell
git clone https://github.com/DannySC05/aws-megathlon.git
cd aws-megathlon
./scripts/verificar-entorno.ps1 -AwsProfile mi-perfil -Region us-east-1
```

La comprobación consulta la identidad de AWS sin modificar recursos. Los permisos de despliegue se verifican por separado. Mantén las credenciales y los datos de trabajo fuera del repositorio.

## Trabajar en equipo

Crea una rama por tarea desde la última versión de `main`. Por ejemplo, para empezar el inicio de sesión web usa los siguientes comandos.

```bash
git switch main
git pull --ff-only
git switch -c feature/login-web
```

Publica tu rama con `git push -u origin HEAD` y abre un pull request hacia `main`. Describe los cambios y las pruebas realizadas. Coordina los cambios de API con quien trabaje en la otra parte de la aplicación.

El primer objetivo compartido es iniciar sesión con Cognito y llamar desde la web a una ruta autenticada de API Gateway y Lambda bajo `/api/v1`.
