import { PAISES_MUNDO } from './paises-mundo';

/**
 * Catálogo geográfico independiente del CSV (el CSV solo trae país y ciudad).
 * Las coordenadas son el CENTRO URBANO aproximado de cada ciudad, no ubicaciones GPS de los destinatarios.
 */
export const POLO_NORTE = { lat: 90, lon: 0, nombre: 'Polo Norte' };

export const CIUDADES: Record<string, { lat: number; lon: number }> = {
  'Argentina|Buenos Aires': { lat: -34.61, lon: -58.38 },
  'Argentina|Cordoba': { lat: -31.42, lon: -64.18 },
  'Argentina|Mendoza': { lat: -32.89, lon: -68.84 },
  'Argentina|Rosario': { lat: -32.95, lon: -60.64 },
  'Bolivia|Cochabamba': { lat: -17.39, lon: -66.16 },
  'Bolivia|La Paz': { lat: -16.5, lon: -68.15 },
  'Bolivia|Santa Cruz': { lat: -17.78, lon: -63.18 },
  'Brasil|Brasilia': { lat: -15.79, lon: -47.88 },
  'Brasil|Rio de Janeiro': { lat: -22.91, lon: -43.17 },
  'Brasil|Salvador': { lat: -12.97, lon: -38.51 },
  'Brasil|Sao Paulo': { lat: -23.55, lon: -46.63 },
  'Chile|Concepcion': { lat: -36.83, lon: -73.05 },
  'Chile|Santiago': { lat: -33.45, lon: -70.67 },
  'Chile|Valparaiso': { lat: -33.05, lon: -71.62 },
  'Colombia|Barranquilla': { lat: 10.96, lon: -74.8 },
  'Colombia|Bogota': { lat: 4.71, lon: -74.07 },
  'Colombia|Cali': { lat: 3.45, lon: -76.53 },
  'Colombia|Medellin': { lat: 6.24, lon: -75.58 },
  'Ecuador|Cuenca': { lat: -2.9, lon: -79.0 },
  'Ecuador|Guayaquil': { lat: -2.17, lon: -79.92 },
  'Ecuador|Manta': { lat: -0.97, lon: -80.71 },
  'Ecuador|Quito': { lat: -0.18, lon: -78.47 },
  'Espana|Barcelona': { lat: 41.39, lon: 2.17 },
  'Espana|Madrid': { lat: 40.42, lon: -3.7 },
  'Espana|Sevilla': { lat: 37.39, lon: -5.98 },
  'Espana|Valencia': { lat: 39.47, lon: -0.38 },
  'Francia|Lyon': { lat: 45.76, lon: 4.84 },
  'Francia|Marsella': { lat: 43.3, lon: 5.37 },
  'Francia|Paris': { lat: 48.86, lon: 2.35 },
  'Francia|Toulouse': { lat: 43.6, lon: 1.44 },
  'Mexico|Ciudad de Mexico': { lat: 19.43, lon: -99.13 },
  'Mexico|Guadalajara': { lat: 20.67, lon: -103.35 },
  'Mexico|Monterrey': { lat: 25.67, lon: -100.31 },
  'Mexico|Puebla': { lat: 19.04, lon: -98.2 },
  'Peru|Arequipa': { lat: -16.41, lon: -71.54 },
  'Peru|Cusco': { lat: -13.53, lon: -71.97 },
  'Peru|Lima': { lat: -12.05, lon: -77.04 },
  'Peru|Trujillo': { lat: -8.11, lon: -79.03 },
  'Uruguay|Montevideo': { lat: -34.9, lon: -56.16 },
  'Uruguay|Punta del Este': { lat: -34.96, lon: -54.95 },
  'Uruguay|Salto': { lat: -31.39, lon: -57.96 },
  'Venezuela|Barquisimeto': { lat: 10.07, lon: -69.32 },
  'Venezuela|Caracas': { lat: 10.48, lon: -66.9 },
  'Venezuela|Maracaibo': { lat: 10.65, lon: -71.64 },
};


/** Ciudades adicionales (centro urbano aproximado) para solicitudes nuevas fuera del CSV. Nombres sin tildes, como el dataset. */
const EXTRA: [string, string, number, number][] = [
  ['Argentina', 'La Plata', -34.92, -57.95], ['Argentina', 'Mar del Plata', -38.0, -57.56], ['Argentina', 'Tucuman', -26.81, -65.22], ['Argentina', 'Salta', -24.79, -65.41], ['Argentina', 'Ushuaia', -54.8, -68.3], ['Argentina', 'Bariloche', -41.13, -71.31], ['Argentina', 'Neuquen', -38.95, -68.06],
  ['Bolivia', 'Sucre', -19.05, -65.26], ['Bolivia', 'Oruro', -17.97, -67.11], ['Bolivia', 'Potosi', -19.58, -65.75], ['Bolivia', 'Tarija', -21.53, -64.73], ['Bolivia', 'El Alto', -16.5, -68.19],
  ['Brasil', 'Belo Horizonte', -19.92, -43.94], ['Brasil', 'Fortaleza', -3.73, -38.53], ['Brasil', 'Recife', -8.05, -34.88], ['Brasil', 'Porto Alegre', -30.03, -51.23], ['Brasil', 'Curitiba', -25.43, -49.27], ['Brasil', 'Manaus', -3.12, -60.02], ['Brasil', 'Belem', -1.46, -48.5], ['Brasil', 'Florianopolis', -27.6, -48.55],
  ['Chile', 'Antofagasta', -23.65, -70.4], ['Chile', 'Temuco', -38.74, -72.6], ['Chile', 'La Serena', -29.9, -71.25], ['Chile', 'Punta Arenas', -53.16, -70.91], ['Chile', 'Iquique', -20.21, -70.15], ['Chile', 'Vina del Mar', -33.02, -71.55], ['Chile', 'Puerto Montt', -41.47, -72.94],
  ['Colombia', 'Cartagena', 10.39, -75.48], ['Colombia', 'Bucaramanga', 7.12, -73.12], ['Colombia', 'Pereira', 4.81, -75.69], ['Colombia', 'Santa Marta', 11.24, -74.2], ['Colombia', 'Manizales', 5.07, -75.52], ['Colombia', 'Cucuta', 7.89, -72.5],
  ['Ecuador', 'Ambato', -1.25, -78.62], ['Ecuador', 'Loja', -4.0, -79.2], ['Ecuador', 'Machala', -3.26, -79.96], ['Ecuador', 'Esmeraldas', 0.96, -79.65], ['Ecuador', 'Portoviejo', -1.05, -80.45], ['Ecuador', 'Riobamba', -1.67, -78.65], ['Ecuador', 'Ibarra', 0.35, -78.12], ['Ecuador', 'Santo Domingo', -0.25, -79.17], ['Ecuador', 'Puerto Ayora', -0.74, -90.31], ['Ecuador', 'Salinas', -2.21, -80.95], ['Ecuador', 'Latacunga', -0.93, -78.62], ['Ecuador', 'Babahoyo', -1.8, -79.53], ['Ecuador', 'Quevedo', -1.03, -79.46], ['Ecuador', 'Duran', -2.17, -79.84], ['Ecuador', 'Milagro', -2.13, -79.59],
  ['Espana', 'Bilbao', 43.26, -2.93], ['Espana', 'Malaga', 36.72, -4.42], ['Espana', 'Zaragoza', 41.65, -0.89], ['Espana', 'Granada', 37.18, -3.6], ['Espana', 'Palma', 39.57, 2.65], ['Espana', 'Valladolid', 41.65, -4.72], ['Espana', 'Alicante', 38.35, -0.48], ['Espana', 'Madrid', 40.42, -3.7], ['Espana', 'Sevilla', 37.39, -5.98], ['Espana', 'Valencia', 39.47, -0.38],
  ['Francia', 'Paris', 48.86, 2.35], ['Francia', 'Lyon', 45.76, 4.84], ['Francia', 'Marsella', 43.3, 5.37], ['Francia', 'Marseille', 43.3, 5.37], ['Francia', 'Toulouse', 43.6, 1.44], ['Francia', 'Niza', 43.7, 7.27], ['Francia', 'Nice', 43.7, 7.27], ['Francia', 'Burdeos', 44.84, -0.58], ['Francia', 'Bordeaux', 44.84, -0.58], ['Francia', 'Lille', 50.63, 3.06], ['Francia', 'Nantes', 47.22, -1.55], ['Francia', 'Estrasburgo', 48.58, 7.75],
  ['Mexico', 'Guadalajara', 20.67, -103.35], ['Mexico', 'Ciudad de Mexico', 19.43, -99.13], ['Mexico', 'CDMX', 19.43, -99.13], ['Mexico', 'Tijuana', 32.51, -117.04], ['Mexico', 'Leon', 21.12, -101.68], ['Mexico', 'Cancun', 21.16, -86.85], ['Mexico', 'Merida', 20.97, -89.62], ['Mexico', 'Queretaro', 20.59, -100.39], ['Mexico', 'Oaxaca', 17.07, -96.73], ['Mexico', 'Veracruz', 19.17, -96.13], ['Mexico', 'Chihuahua', 28.63, -106.07], ['Mexico', 'Acapulco', 16.85, -99.82],
  ['Peru', 'Piura', -5.19, -80.63], ['Peru', 'Chiclayo', -6.77, -79.84], ['Peru', 'Iquitos', -3.75, -73.25], ['Peru', 'Huancayo', -12.07, -75.2], ['Peru', 'Puno', -15.84, -70.02], ['Peru', 'Tacna', -18.01, -70.25], ['Peru', 'Callao', -12.05, -77.12],
  ['Uruguay', 'Paysandu', -32.32, -58.08], ['Uruguay', 'Colonia del Sacramento', -34.47, -57.84], ['Uruguay', 'Maldonado', -34.91, -54.96], ['Uruguay', 'Rivera', -30.9, -55.55], ['Uruguay', 'Las Piedras', -34.73, -56.22],
  ['Venezuela', 'Valencia', 10.16, -68.0], ['Venezuela', 'Maracay', 10.25, -67.6], ['Venezuela', 'Ciudad Guayana', 8.35, -62.64], ['Venezuela', 'Merida', 8.59, -71.14], ['Venezuela', 'Barcelona', 10.13, -64.69], ['Venezuela', 'Puerto La Cruz', 10.21, -64.63], ['Venezuela', 'San Cristobal', 7.77, -72.22], ['Venezuela', 'Ciudad Bolivar', 8.13, -63.55],
  ['Estados Unidos', 'Washington', 38.9, -77.04], ['Estados Unidos', 'Nueva York', 40.71, -74.0], ['Estados Unidos', 'New York', 40.71, -74.0], ['Estados Unidos', 'Los Angeles', 34.05, -118.24], ['Estados Unidos', 'Miami', 25.76, -80.19], ['Estados Unidos', 'Chicago', 41.88, -87.63], ['Estados Unidos', 'Houston', 29.76, -95.37],
  ['Canada', 'Ottawa', 45.42, -75.7], ['Canada', 'Toronto', 43.65, -79.38], ['Canada', 'Montreal', 45.5, -73.57], ['Canada', 'Vancouver', 49.28, -123.12],
  ['Paraguay', 'Asuncion', -25.26, -57.58], ['Paraguay', 'Ciudad del Este', -25.51, -54.61], ['Paraguay', 'Encarnacion', -27.33, -55.87],
  ['Panama', 'Ciudad de Panama', 8.98, -79.52], ['Panama', 'Panama', 8.98, -79.52], ['Panama', 'Colon', 9.36, -79.9], ['Panama', 'David', 8.43, -82.43],
  ['Costa Rica', 'San Jose', 9.93, -84.08], ['Guatemala', 'Ciudad de Guatemala', 14.63, -90.51], ['Guatemala', 'Guatemala', 14.63, -90.51], ['Honduras', 'Tegucigalpa', 14.07, -87.19], ['Honduras', 'San Pedro Sula', 15.5, -88.03],
  ['El Salvador', 'San Salvador', 13.69, -89.22], ['Nicaragua', 'Managua', 12.11, -86.24], ['Cuba', 'La Habana', 23.11, -82.37], ['Republica Dominicana', 'Santo Domingo', 18.49, -69.93], ['Republica Dominicana', 'Santiago de los Caballeros', 19.45, -70.7], ['Puerto Rico', 'San Juan', 18.47, -66.11],
  ['Portugal', 'Lisboa', 38.72, -9.14], ['Portugal', 'Oporto', 41.15, -8.61], ['Italia', 'Roma', 41.9, 12.5], ['Italia', 'Milan', 45.46, 9.19], ['Alemania', 'Berlin', 52.52, 13.4], ['Alemania', 'Munich', 48.14, 11.58], ['Reino Unido', 'Londres', 51.51, -0.13],
  ['Paises Bajos', 'Amsterdam', 52.37, 4.9], ['Belgica', 'Bruselas', 50.85, 4.35], ['Suiza', 'Zurich', 47.37, 8.54], ['Irlanda', 'Dublin', 53.35, -6.26], ['Polonia', 'Varsovia', 52.23, 21.01], ['Austria', 'Viena', 48.21, 16.37], ['Grecia', 'Atenas', 37.98, 23.73],
  ['Finlandia', 'Rovaniemi', 66.5, 25.73], ['Finlandia', 'Helsinki', 60.17, 24.94], ['Noruega', 'Oslo', 59.91, 10.75], ['Suecia', 'Estocolmo', 59.33, 18.07], ['Groenlandia', 'Nuuk', 64.18, -51.72], ['Rusia', 'Moscu', 55.76, 37.62],
  ['Japon', 'Tokio', 35.68, 139.69], ['China', 'Pekin', 39.9, 116.4], ['India', 'Nueva Delhi', 28.61, 77.21], ['Corea del Sur', 'Seul', 37.57, 126.98], ['Filipinas', 'Manila', 14.6, 120.98], ['Turquia', 'Estambul', 41.01, 28.98], ['Israel', 'Jerusalen', 31.77, 35.21],
  ['Australia', 'Sidney', -33.87, 151.21], ['Nueva Zelanda', 'Auckland', -36.85, 174.76], ['Sudafrica', 'Johannesburgo', -26.2, 28.05], ['Marruecos', 'Rabat', 34.02, -6.84], ['Egipto', 'El Cairo', 30.04, 31.24], ['Nigeria', 'Lagos', 6.52, 3.38], ['Kenia', 'Nairobi', -1.29, 36.82],
];

/** Centro aproximado de cada país: se usa cuando la ciudad no está en el catálogo. */
const PAISES: Record<string, [number, number]> = {
  Argentina: [-34, -64], Bolivia: [-16.5, -64.7], Brasil: [-10.8, -52.9], Chile: [-33.5, -70.7], Colombia: [4.6, -74.1], Ecuador: [-1.5, -78.5], Espana: [40.2, -3.7], Francia: [46.6, 2.4], Mexico: [23.6, -102.5], Peru: [-9.2, -75.0], Uruguay: [-32.8, -56.0], Venezuela: [7.1, -66.2],
  Paraguay: [-23.4, -58.4], 'Estados Unidos': [39.8, -98.6], Canada: [56.1, -106.3], Panama: [8.5, -80.1], 'Costa Rica': [9.75, -83.75], Guatemala: [15.8, -90.2], Honduras: [14.8, -86.8], 'El Salvador': [13.8, -88.9], Nicaragua: [12.9, -85.2], Cuba: [21.5, -79.5], 'Republica Dominicana': [18.7, -70.2], 'Puerto Rico': [18.2, -66.5], Haiti: [19.0, -72.3], Jamaica: [18.1, -77.3],
  Portugal: [39.6, -8.0], Italia: [42.8, 12.5], Alemania: [51.2, 10.4], 'Reino Unido': [54.0, -2.0], 'Paises Bajos': [52.1, 5.3], Belgica: [50.6, 4.6], Suiza: [46.8, 8.2], Irlanda: [53.4, -8.2], Polonia: [51.9, 19.1], Austria: [47.5, 14.6], Grecia: [39.1, 21.8], Dinamarca: [56.0, 10.0], Islandia: [64.9, -18.6],
  Finlandia: [64.0, 26.0], Noruega: [61.0, 8.5], Suecia: [62.0, 15.0], Groenlandia: [72.0, -40.0], Rusia: [61.5, 105.3], Japon: [36.2, 138.3], China: [35.9, 104.2], India: [22.0, 79.0], 'Corea del Sur': [36.5, 127.8], Filipinas: [12.9, 121.8], Turquia: [39.0, 35.2], Israel: [31.0, 34.9],
  Australia: [-25.3, 133.8], 'Nueva Zelanda': [-41.0, 174.0], Sudafrica: [-30.6, 22.9], Marruecos: [31.8, -7.1], Egipto: [26.8, 30.8], Nigeria: [9.1, 8.7], Kenia: [0.0, 37.9],
};
const ALIAS_PAIS: Record<string, string> = { brazil: 'brasil', 'estados unidos de america': 'estados unidos', eeuu: 'estados unidos', 'ee uu': 'estados unidos', usa: 'estados unidos', 'united states': 'estados unidos', spain: 'espana', france: 'francia', 'reino unido de gran bretana': 'reino unido', inglaterra: 'reino unido', holanda: 'paises bajos', 'rep dominicana': 'republica dominicana' };

/** Normaliza para comparar: sin tildes, minúsculas, espacios simples ("Bogotá " = "bogota"). */
export const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const np = (p: string) => ALIAS_PAIS[normalizar(p)] ?? normalizar(p);

const INDICE = new Map<string, { lat: number; lon: number }>();
for (const [p, c, lat, lon] of EXTRA) INDICE.set(`${np(p)}|${normalizar(c)}`, { lat, lon });
for (const [k, v] of Object.entries(CIUDADES)) { const [p, c] = k.split('|'); INDICE.set(`${np(p)}|${normalizar(c)}`, v); }
// Centro de cada país: primero los ajustados a mano; después los ~236 países del mundo (con nombres en español e inglés).
const CENTROS = new Map<string, { lat: number; lon: number; nombre: string }>(Object.entries(PAISES).map(([p, [lat, lon]]) => [np(p), { lat, lon, nombre: p }]));
for (const [nombre, alias, lat, lon] of PAISES_MUNDO) {
  const propio = CENTROS.get(np(nombre)) ?? alias.map((a) => CENTROS.get(np(a))).find(Boolean);
  for (const a of [nombre, ...alias]) if (!CENTROS.has(np(a))) CENTROS.set(np(a), propio ?? { lat, lon, nombre });
}

/** Clave de una ubicación "aprendida" (marcada en el mapa al registrar una ciudad nueva). */
export const claveUbicacion = (pais: string, ciudad: string) => `${np(pais)}|${normalizar(ciudad)}`;
export type Aprendidas = Map<string, { lat: number; lon: number }>;
export const centroPais = (pais: string) => CENTROS.get(np(pais));

export type Precision = 'ciudad' | 'pais';
/** Coordenadas para el mapa: ciudad del catálogo; si no, centro aproximado del país; si tampoco, undefined. */
export function coordenadas(pais: string, ciudad: string, aprendidas?: Aprendidas): { lat: number; lon: number; precision: Precision } | undefined {
  const k = claveUbicacion(pais, ciudad);
  const c = INDICE.get(k) ?? aprendidas?.get(k);
  if (c) return { lat: c.lat, lon: c.lon, precision: 'ciudad' };
  const p = CENTROS.get(np(pais));
  return p ? { lat: p.lat, lon: p.lon, precision: 'pais' } : undefined;
}

/** Catálogo para sugerencias del formulario: países y sus ciudades conocidas. */
export function catalogoUbicaciones() {
  const m = new Map<string, Set<string>>();
  for (const p of Object.keys(PAISES)) m.set(p, new Set());
  const vistos = new Set(Object.keys(PAISES).map(np));
  for (const [nombre, alias] of PAISES_MUNDO) if (![nombre, ...alias].some((a) => vistos.has(np(a)))) { m.set(nombre, new Set()); vistos.add(np(nombre)); }
  for (const [p, c] of EXTRA) m.get(p)?.add(c);
  for (const k of Object.keys(CIUDADES)) { const [p, c] = k.split('|'); (m.get(p) ?? m.set(p, new Set()).get(p)!).add(c); }
  return [...m.entries()].map(([pais, cs]) => ({ pais, ciudades: [...cs].sort() })).sort((a, b) => a.pais.localeCompare(b.pais));
}
