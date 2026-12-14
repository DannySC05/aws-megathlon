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

export const coordenadas = (pais: string, ciudad: string) => CIUDADES[`${pais}|${ciudad}`];
