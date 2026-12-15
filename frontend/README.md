# Frontend · NORTH POLE Delivery Center

SPA React 19 + Vite 7 + TypeScript + Tailwind. Node.js ≥ 22.

```sh
npm ci
cp .env.example .env.local     # ajusta la URL de la API y el proveedor de acceso
npm run dev                    # http://localhost:5173
npm run build                  # tsc + vite build → dist/
```

## Conexión con la API

Todo pasa por `src/lib/api.ts` (`fetch` + `Authorization: Bearer`). **La interfaz no contiene SDK ni credenciales de AWS**; solo habla con la API `/api/v1` (rutas en `backend/src/router.ts`).

| Variable | Descripción |
| --- | --- |
| `VITE_API_URL` | Base de la API (local: `http://localhost:8787/api/v1`; AWS: salida `ApiUrl` del stack) |
| `VITE_AUTH_PROVIDER` | `local` (usuarios de desarrollo) o `cognito` (formulario propio con Cognito; alternativa Hosted UI con Code + PKCE) |
| `VITE_COGNITO_DOMAIN` | Dominio de Cognito (región del login y Hosted UI; solo `cognito`) |
| `VITE_COGNITO_CLIENT_ID` | Cliente público de la User Pool (solo `cognito`) |

Los valores `VITE_*` quedan dentro del paquete público: nunca pongas secretos en ellos.

## Pantallas

Dashboard · Mapa mundial (globo 3D / mapa 2D sin teselas externas) · Solicitudes · Entregas · Centro de seguridad · Recuperación · Historial de cambios · Usuarios y permisos · Configuración. El menú muestra solo lo que el rol puede usar y el servidor vuelve a comprobarlo en cada petición.

- Los puntos del mapa son el centro urbano aproximado de cada ciudad (no GPS) y las líneas son rutas ilustrativas.
- Los indicadores salen de la API y muestran cuándo se observaron.
- El simulador de sabotaje del Centro de seguridad solo aparece con `VITE_AUTH_PROVIDER=local`.

## Publicación

Amplify Hosting con `scripts/publicar-frontend.ps1` (compila con las salidas de la pila y publica el zip). Reglas de reescritura SPA definidas en la plantilla. URL: https://main.d2iylwvw99kyjf.amplifyapp.com
