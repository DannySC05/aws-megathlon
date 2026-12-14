import { canonical, hashContenido, hashEditable, sha256 } from '../domain/hash';
import { ESTADOS, type Estado, type Payload, type Solicitud } from '../domain/types';
import { CondFailed, type Ctx } from '../ports';

export const COLUMNAS = ['id_solicitud', 'nombre', 'apellido', 'edad', 'pais', 'ciudad', 'regalo', 'cantidad', 'fecha_solicitud', 'estado_entrega'];

export function parsearCsv(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  const t = texto.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') (campo += '"'), i++;
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') (fila.push(campo), (campo = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(campo);
      campo = '';
      if (fila.some((x) => x !== '')) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  if (campo !== '' || fila.length) (fila.push(campo), filas.push(fila));
  return filas;
}

export interface ErrorImportacion {
  linea: number;
  id?: string;
  error: string;
}

export function validarCsv(texto: string): { filas: { id: string; payload: Payload }[]; errores: ErrorImportacion[] } {
  const f = parsearCsv(texto);
  const errores: ErrorImportacion[] = [];
  if (!f.length || canonical(f[0]) !== canonical(COLUMNAS)) {
    return { filas: [], errores: [{ linea: 1, error: `Encabezado inválido. Se esperaba: ${COLUMNAS.join(',')}` }] };
  }
  const vistos = new Set<string>();
  const filas: { id: string; payload: Payload }[] = [];
  f.slice(1).forEach((r, i) => {
    const linea = i + 2;
    const [id, nombre, apellido, edad, pais, ciudad, regalo, cantidad, fecha, estado] = r;
    const e = (m: string) => errores.push({ linea, id, error: m });
    if (r.length !== COLUMNAS.length) return e(`Se esperaban ${COLUMNAS.length} columnas y hay ${r.length}.`);
    for (const [k, v] of Object.entries({ id_solicitud: id, nombre, apellido, pais, ciudad, regalo })) if (!v?.trim()) e(`"${k}" vacío.`);
    if (vistos.has(id)) e('Identificador duplicado.');
    vistos.add(id);
    if (!/^\d+$/.test(edad) || +edad > 120) e('"edad" inválida.');
    if (!/^\d+$/.test(cantidad) || +cantidad < 1) e('"cantidad" inválida.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) e('"fecha_solicitud" inválida.');
    if (!(ESTADOS as readonly string[]).includes(estado)) e(`Estado desconocido: "${estado}".`);
    if (!errores.some((x) => x.linea === linea))
      filas.push({ id, payload: { nombre, apellido, edad: +edad, pais, ciudad, regalo, cantidad: +cantidad, fecha_solicitud: fecha, estado_entrega: estado as Estado } });
  });
  return { filas, errores };
}

/**
 * Carga técnica (script privilegiado, no la API): conserva los bytes del CSV, valida todo el archivo,
 * carga por claves originales sin sobrescribir al repetir, y crea checkpoint + manifiesto en la bóveda.
 * El modo queda en SEGURO hasta que Santa valide el lote.
 */
export async function importarDataset(ctx: Ctx, csv: Buffer, nombreArchivo = 'dataset_navidad_2026.csv') {
  const resumenPrevio = await ctx.db.table('configuracion').get('LOTE', 'RESUMEN');
  const { filas, errores } = validarCsv(csv.toString('utf8'));
  if (errores.length) return { ok: false as const, errores };
  if (resumenPrevio) return { ok: true as const, yaImportado: true as const, resumen: resumenPrevio };

  const batchId = new Date(ctx.now()).toISOString().replace(/\D/g, '').slice(0, 14);
  const ts = ctx.now().toISOString();
  const items: Record<string, Solicitud> = {};
  for (const { id, payload } of filas)
    items[id] = {
      pk: id,
      sk: 'A',
      id_solicitud: id,
      schemaVersion: 1,
      payload,
      gestion: { aprobacion: 'NO_REGISTRADA', lote_id: 'LOTE-INICIAL' },
      version: 1,
      origen: 'IMPORTACION',
      actualizado_por: 'IMPORTACION',
      actualizado_en: ts,
      operacion_id: `IMPORTACION:${batchId}`,
    };

  const hashCsv = sha256(csv);
  const dataset = await ctx.evidence.putJson('boveda', 'lote/dataset.json', { nombre: nombreArchivo, sha256: hashCsv, bytes: csv.length, csv: csv.toString('utf8') });
  const checkpoint = await ctx.evidence.putJson('boveda', 'lote/checkpoint.json', { creado_en: ts, items });
  const claves = Object.fromEntries(Object.values(items).map((s) => [s.id_solicitud, { hash: hashContenido(s), editable: hashEditable(s) }]));
  const manifiesto = await ctx.evidence.putJson('boveda', 'lote/manifiesto.json', { creado_en: ts, dataset, checkpoint, claves });

  const porEstado = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<string, number>;
  let unidades = 0;
  for (const { payload } of filas) (porEstado[payload.estado_entrega]++, (unidades += payload.cantidad));

  // 1) el modo SEGURO existe antes de cargar; 2) filas por clave original sin sobrescribir.
  try {
    await ctx.db.table('configuracion').put({ pk: 'MODO', sk: 'A', modo: 'SEGURO', revision: 1, motivo: 'Bootstrap: carga inicial pendiente de validación', actor: 'IMPORTACION', ts }, [{ kind: 'absent' }]);
  } catch (e) {
    if (!(e instanceof CondFailed)) throw e;
  }
  const lista = Object.values(items);
  let cargadas = 0;
  let omitidas = 0;
  for (let i = 0; i < lista.length; i += 25) {
    await Promise.all(
      lista.slice(i, i + 25).map(async (s) => {
        try {
          await ctx.db.table('solicitudes').put(s, [{ kind: 'absent' }]);
          cargadas++;
        } catch (e) {
          if (!(e instanceof CondFailed)) throw e;
          omitidas++;
        }
      }),
    );
  }
  const resumen = {
    pk: 'LOTE',
    sk: 'RESUMEN',
    total: filas.length,
    unidades,
    por_estado: porEstado,
    dataset,
    checkpoint,
    checkpoint_hash: sha256(canonical(items)),
    manifiesto,
    manifest_hash: sha256(canonical(claves)),
    hash_csv_bytes: hashCsv,
    hash_contenido_tipado: sha256(canonical(Object.keys(claves).sort().map((k) => claves[k].hash))),
    importado_en: ts,
  };
  await ctx.db.table('configuracion').put(resumen, [{ kind: 'absent' }]);
  return { ok: true as const, yaImportado: false as const, cargadas, omitidas, resumen };
}
