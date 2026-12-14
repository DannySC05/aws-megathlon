# Frontend

SPA React + Vite + TypeScript + Tailwind. Usa Node.js 24. Desde esta carpeta:

```sh
npm ci
npm run dev
npm run build
```

El diseño preliminar incluye el dashboard de Santa y el centro de rescate. Desde **Revisar incidente** se puede seleccionar una referencia, revisar el plan y simular una aprobación con resultado parcial. Los datos de demostración están en `src/demo.ts`. El acceso, los roles y la API requieren la integración posterior con el backend.

Los filtros suman las unidades de ejemplo por país y estado. El panel inicial muestra 1.000 solicitudes, 1.188 unidades y 5 % entregado.

## Integración pendiente

La vista representa a Santa. No autentica usuarios ni ejecuta recuperaciones reales. Al conectar Cognito, enviar el access token a la API bajo `/api/v1`. Los tres roles pueden consultar `GET /dashboard/operacion`. Reservar `GET /dashboard/proteccion` y el rescate para Santa, con autorización en el servidor. La aprobación real debe validar la revisión y la huella del plan en el backend.

Publicación prevista en Amplify Hosting.
