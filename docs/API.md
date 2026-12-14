# API REST `/api/v1`

Generado por `npm run docs:api` desde la tabla de rutas del backend (`backend/src/router.ts`). El contrato OpenAPI está en [`openapi.json`](openapi.json).

Autenticación: `Authorization: Bearer <access token de Cognito>` (en local: `Bearer dev:<santa|supervisor|operador>`). Errores: `{ "error": { "codigo", "mensaje", "detalle" } }`.

| Método | Ruta | Lambda | Roles | Descripción |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/me` | operaciones | SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR | Usuario y rol autenticados |
| GET | `/api/v1/permisos` | operaciones | SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR | Matriz de roles y permisos |
| GET | `/api/v1/solicitudes` | operaciones | SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR | Listar solicitudes (filtros, orden y paginación) |
| GET | `/api/v1/solicitudes/:id` | operaciones | SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR | Detalle con todos los campos e historial |
| POST | `/api/v1/solicitudes` | operaciones | SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR | Registrar una solicitud (entrega Pendiente, aprobación PENDIENTE) |
| PATCH | `/api/v1/solicitudes/:id` | operaciones | SANTA, ELFO_SUPERVISOR | Editar campos permitidos (solo entrega Pendiente) |
| POST | `/api/v1/solicitudes/:id/entrega` | operaciones | SANTA, ELFO_SUPERVISOR | Avanzar la preparación/entrega al siguiente estado |
| GET | `/api/v1/modo` | operaciones | SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR | Modo actual de la aplicación (NORMAL/SEGURO) |
| GET | `/api/v1/dashboard/operacion` | operaciones | SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR | Indicadores operativos con fecha de observación |
| GET | `/api/v1/mapa/resumen` | operaciones | SANTA, ELFO_SUPERVISOR, ELFO_OPERADOR | Ciudades agrupadas con solicitudes y unidades |
| GET | `/api/v1/lote/resumen` | administracion | SANTA | Resumen de la carga inicial y su validación |
| POST | `/api/v1/lote/validar` | administracion | SANTA | Validar el lote inicial (autorización LOTE) |
| PUT | `/api/v1/modo` | administracion | SANTA | Activar/desactivar modo seguro |
| POST | `/api/v1/solicitudes/:id/decision` | administracion | SANTA | Aprobar o rechazar una solicitud |
| POST | `/api/v1/solicitudes/:id/reabrir` | administracion | SANTA | Reabrir una decisión (solo entrega Pendiente) |
| DELETE | `/api/v1/solicitudes/:id` | administracion | SANTA | Eliminar con motivo (tombstone) |
| POST | `/api/v1/planes/:id/aprobar` | administracion | SANTA | Aprobar la revisión exacta de un plan e iniciar el rescate |
| GET | `/api/v1/incidentes` | planes | SANTA | Listar incidentes con criticidad |
| GET | `/api/v1/incidentes/:id` | planes | SANTA | Detalle de un incidente |
| POST | `/api/v1/incidentes` | planes | SANTA | Reportar un incidente manualmente |
| GET | `/api/v1/referencias` | planes | SANTA | Referencias de recuperación disponibles |
| POST | `/api/v1/planes` | planes | SANTA | Preparar un plan de rescate (no modifica datos) |
| GET | `/api/v1/planes` | planes | SANTA | Listar planes |
| GET | `/api/v1/planes/:id` | planes | SANTA | Plan, comparación, recibos y verificación |
| POST | `/api/v1/planes/:id/revisiones` | planes | SANTA | Recalcular el plan (nueva revisión) |
| GET | `/api/v1/dashboard/proteccion` | planes | SANTA | Indicadores de protección, captura e incidentes |
| GET | `/api/v1/libro-cambios` | planes | SANTA | Historial de cambios capturados |
| POST | `/api/v1/integridad/comprobar` | verificacion | SANTA | Comprobar integridad contra una referencia |
| GET | `/api/v1/planes/:id/reporte` | verificacion | SANTA | Reporte JSON del rescate |

Códigos: 400 validación · 401 sin sesión · 403 rol sin permiso · 404 no existe · 409 conflicto (versión, estado, decisión vigente, huella) · 423 modo SEGURO.
Idempotencia: las operaciones sensibles se protegen con condiciones (`version_esperada`, clave de recibo `plan+registro+revisión`, nombre de ejecución determinista `rescate-<plan>-r<rev>`); repetir una petición no duplica efectos.
