# Despliegue local (sin AWS)

Requisitos: Node ≥ 22 y npm.

```powershell
cd backend
npm ci
npm run importar                 # lee ../datos/dataset_navidad_2026.csv → backend/data-local (repetible, no duplica)
npm run dev                      # http://localhost:8787/api/v1
cd ..\frontend
npm ci
copy .env.example .env.local     # VITE_AUTH_PROVIDER=local (por defecto)
npm run dev                      # http://localhost:5173
```

1. Entra como **Santa**. El modo arranca en **SEGURO** (escrituras bloqueadas) hasta validar el lote.
2. *Centro de seguridad → Validar lote inicial* (se recalculan conteos y hashes).
3. *Volver a modo normal* con un motivo.
4. Prueba el flujo: aprobar una solicitud → avanzar entrega; entra como Elfo Operador y comprueba que no ve el Centro de seguridad (y la API devuelve 403).
5. **Sabotaje:** botón *Eliminar 3 registros directamente* (solo en local) → aparece un incidente ALTA → *Preparar recuperación* → revisar comparación → aprobar → seguimiento y reporte.

Diferencias con AWS: archivos JSON en vez de DynamoDB/S3; el *stream* se emula con una cola secuencial; no hay Object Lock; Step Functions se emula en proceso.
