import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { conectarStreamLocal, construirContexto } from '../context';
import { MemoryDb } from '../adapters/memory-db';
import { importarDataset } from '../services/importacion';

/**
 * Carga técnica del CSV oficial (script privilegiado). Funciona contra el entorno LOCAL o contra AWS,
 * según DATABASE_PROVIDER / STORAGE_PROVIDER. Es repetible: no duplica ni sobrescribe.
 *   Local:  npm run importar -- ../datos/dataset_navidad_2026.csv
 *   AWS:    ver scripts/cargar-datos.ps1 (exporta las variables de la pila desplegada)
 */
const archivo = resolve(process.argv[2] ?? '../datos/dataset_navidad_2026.csv');
const ctx = construirContexto();
const stream = ctx.db instanceof MemoryDb ? conectarStreamLocal(ctx) : undefined;
const r = await importarDataset(ctx, readFileSync(archivo), archivo.split(/[\\/]/).pop());
if (!r.ok) {
  console.error(`Importación rechazada (${r.errores.length} errores):`);
  for (const e of r.errores.slice(0, 20)) console.error(`  línea ${e.linea} ${e.id ?? ''}: ${e.error}`);
  process.exit(1);
}
if (r.yaImportado) console.log('Ya importado: no se duplicó nada.', { total: r.resumen.total });
else console.log('Importación completa', { cargadas: r.cargadas, omitidas: r.omitidas, total: r.resumen.total, unidades: r.resumen.unidades, por_estado: r.resumen.por_estado });

if (stream) await stream.drenar();
else {
  // AWS: no se abre NORMAL hasta comprobar que la captura registró el estado inicial.
  const total = r.yaImportado ? r.resumen.total : r.resumen.total;
  for (let i = 0; i < 60; i++) {
    const h = (await ctx.db.table('historial').scan()).filter((x) => x.tipo === 'INSERT' && x.estado_archivo === 'ARCHIVADO').length;
    console.log(`Captura: ${h}/${total} altas archivadas`);
    if (h >= total) break;
    await new Promise((s) => setTimeout(s, 5000));
  }
}
console.log('Siguiente paso: Santa revisa el resumen y valida el lote en la aplicación; después se abre el modo NORMAL.');
