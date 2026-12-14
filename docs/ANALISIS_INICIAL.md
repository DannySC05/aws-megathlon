# Análisis inicial

## Reto
Santa mantiene solicitudes de regalos y su entrega; el Grinch puede alterar o borrar datos. Se pide una app con roles, registro de cambios, detección de incidentes y recuperación aprobada por Santa, desplegada en AWS.

## Dataset oficial (`datos/dataset_navidad_2026.csv`) — verificado
| Dato | Valor |
| --- | --- |
| Filas / IDs únicos | 1.000 / 1.000 (`NAV-0001`…`NAV-1000`) |
| Unidades (suma de `cantidad`) | 1.188 |
| Estados de entrega | Pendiente 250 · En preparacion 300 · Listo para envio 250 · Enviado 150 · Entregado 50 |
| Países / ciudades | 12 / 44 (todas con coordenadas aproximadas en el catálogo geográfico) |
| Codificación | ASCII, sin comillas |

Las columnas son `id_solicitud, nombre, apellido, edad, pais, ciudad, regalo, cantidad, fecha_solicitud, estado_entrega`. No trae coordenadas: el mapa usa el **centro urbano aproximado** de la ciudad y lo declara.

## Decisiones tomadas ante ambigüedad
| Tema | Decisión |
| --- | --- |
| Solicitudes vs. unidades | Se muestran ambas; nunca se mezclan. |
| Aprobación de las filas del CSV | El lote se importa como `NO_REGISTRADA`; Santa **valida el lote completo** (hashes SHA-256 contra el manifiesto) y sus filas pasan a *Lote validado*. Las altas nuevas nacen *Pendiente de aprobación*. |
| Editar una solicitud aprobada | Exige que Santa reabra la decisión; editar siempre vuelve a *Pendiente de aprobación*. |
| Detección | Regla explícita (≥ 3 eliminaciones distintas no autorizadas en 30 s) + modificaciones y altas directas; reporte manual para lo demás. |
| Recuperación | Nunca automática. Plan → comparación antes/después → Santa aprueba la revisión exacta. |
| Identidad | Cognito con grupos; el rol sale del token y se vuelve a validar en cada Lambda. |

## Limitaciones conocidas
- La detección no cubre todos los ataques y no distingue por sí sola un cambio legítimo de uno hostil (por eso hay conflictos y aprobación humana).
- Las consultas del dashboard son *scans* (1.000 registros): correcto para este volumen, no para millones.
- Los tests de contrato de DynamoDB requieren DynamoDB Local y se omiten sin `DYNAMODB_ENDPOINT`.
