# Modelo de datos

Todas las tablas usan `pk` (S) y `sk` (S). Los registros de negocio viven bajo `payload`.

## Solicitudes — `pk = id_solicitud`, `sk = 'A'`
`id_solicitud`, `schemaVersion`, `payload{nombre, apellido, edad, pais, ciudad, regalo, cantidad, fecha_solicitud, estado_entrega}`, `gestion{aprobacion: NO_REGISTRADA|PENDIENTE|APROBADA|RECHAZADA}`, `version` (entero, +1 en cada cambio de la app), `origen` (`IMPORTACION`|`APP`), `actualizado_por`, `actualizado_en`, `operacion_id` (`OP-…`, `IMPORTACION:…`, `RESCATE:…`).
Campos editables: nombre, apellido, edad, país, ciudad, regalo, cantidad. Máximos: texto 60 caracteres.

## Historial — `pk = id_solicitud`, `sk = <ts>#<eventId>`
Una fila por evento de Streams: `tipo` (INSERT/MODIFY/REMOVE), `autorizado`, `actor`, `operacion_id`, `cambios{campo:{antes,despues}}`, `estado_archivo` (PENDIENTE/ARCHIVADO), `evidencia{key,versionId}` (objeto inmutable en la bóveda con el antes/después).

## Incidentes — `pk = INC-…`, `sk = 'A'`
`tipo` (ELIMINACIONES_MASIVAS, MODIFICACION_SOSPECHOSA, ALTA_DIRECTA, MANUAL), `criticidad` BAJA|MEDIA|ALTA, `motivo`, `regla`, `afectados[]`, `creado_en`, `cobertura`. El estado (ABIERTO/EN_RESCATE/RESUELTO) se deriva de los planes asociados.

## Planes — `pk = PLAN#<id>`
`HEAD` (revisión vigente, estado BORRADOR/EN_EJECUCION/EXITO/PARCIAL/FALLO, reporte) · `REV#0001…` (acciones por registro, `huella` SHA-256) · `REC#r<n>#<id>` (recibo por registro, creado con condición *absent*) · `VER#r<n>#<id>` · `EXEC#r<n>`. Más `INTEG#<ts>` (comprobaciones de integridad). Máx. 150 registros por plan.

## Aprobaciones
`SOLICITUD#<id>/ACTUAL` y `…/H#<ts>#<op>` (decisión de Santa con hash de los campos editables) · `LOTE#INICIAL/ACTUAL` (validación del lote) · `ELIMINACION#<id>/A` (tombstone con motivo, para distinguir una eliminación autorizada) · `PLAN#<id>/REV#n` (aprobación de la revisión exacta + huella + ejecución).

## Configuración
`MODO/A` (NORMAL|SEGURO, `revision`, `motivo`, `actor`) · `MODO/EV#<rev>` (historial) · `LOTE/RESUMEN` (totales, hashes del CSV, referencias a dataset/checkpoint/manifiesto en la bóveda).

## Bóveda (S3)
`lote/{dataset,checkpoint,manifiesto}.json` · `historial/<id>/<ts>#<evento>.json`. Operativo: `reportes/<plan>-r<n>.json`, `integridad/<ts>.json`.
