# Arquitectura de la aplicación

```
SPA React ──HTTPS+JWT──▶ API Gateway ──▶ Lambda (por grupo de rutas) ──▶ servicios ──▶ puertos
                                                                             │            ├─ Db        → DynamoDB | MemoryDb
                                                                             │            ├─ Evidence  → S3       | archivos (LOCAL_SIMULADA)
                                                                             │            └─ Workflow  → Step Functions | LocalWorkflow
DynamoDB Streams (Solicitudes) ──▶ Lambda captura ──▶ Historial + evidencia (bóveda) + incidentes
```

## Principios
1. **El frontend no habla con AWS**, solo con `/api/v1`. No hay SDK de AWS ni claves en la SPA.
2. **Backend como fuente de verdad:** permisos, validación y estados se aplican en servidor; el frontend solo adapta la interfaz.
3. **Puertos y adaptadores:** `Db` (get/put/delete/query/scan/transact con condiciones `absent|present|eq`), `Evidence` (`putJson` devuelve clave + `versionId`), `Workflow` (nombre de ejecución determinista). Cambiar de local a AWS es cambiar variables de entorno, no código de negocio.
4. **Escrituras condicionadas:** toda modificación usa `version_esperada` o condiciones sobre el valor observado; las transacciones agrupan la escritura con su registro de aprobación/recibo.

## Flujos
- **Operación:** `POST/PATCH/entrega` → comprobar rol → `CHECK_NORMAL` + escritura con `operacion_id` y `version + 1`.
- **Captura:** evento del stream → clasificar (¿autorizado?) → escribir `Historial` (idempotente por `eventId`) → archivar evidencia en la bóveda → evaluar reglas → crear/actualizar incidente.
- **Rescate:** Santa prepara plan (no toca datos) → revisa → aprueba revisión+huella → `StartExecution(rescate-<plan>-r<rev>)` → *Aplicar* (transacción por registro, idempotente por recibo) → *Verificar* (relectura fuerte vs. referencia) → *Reportar* (JSON en bucket operativo).

## Estados de entrega
`Pendiente → En preparacion → Listo para envio → Enviado → Entregado` (solo hacia adelante, solo con aprobación individual de Santa o lote validado).
