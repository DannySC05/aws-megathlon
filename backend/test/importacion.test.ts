import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importarDataset } from '../src/services/importacion';
import { CSV, crearCtx } from './helpers';

describe('importación del CSV oficial', () => {
  it('conserva IDs, diez campos, 1.000 filas, 1.188 unidades y cinco estados', async () => {
    const { ctx, stream } = crearCtx();
    const r = await importarDataset(ctx, readFileSync(CSV));
    await stream.drenar();
    expect(r.ok && !r.yaImportado && r.cargadas).toBe(1000);
    const filas = await ctx.db.table('solicitudes').scan();
    expect(filas).toHaveLength(1000);
    expect(filas.reduce((a, f) => a + f.payload.cantidad, 0)).toBe(1188);
    const por: Record<string, number> = {};
    filas.forEach((f) => (por[f.payload.estado_entrega] = (por[f.payload.estado_entrega] ?? 0) + 1));
    expect(por).toEqual({ Pendiente: 250, 'En preparacion': 300, 'Listo para envio': 250, Enviado: 150, Entregado: 50 });
    expect(Object.keys(filas[0].payload).sort()).toEqual(['apellido', 'cantidad', 'ciudad', 'edad', 'estado_entrega', 'fecha_solicitud', 'nombre', 'pais', 'regalo']);
    expect(filas.every((f) => f.gestion.aprobacion === 'NO_REGISTRADA' && f.origen === 'IMPORTACION')).toBe(true);
    const nombres = new Set(filas.map((f) => `${f.payload.nombre}|${f.payload.apellido}`));
    expect(nombres.size).toBeLessThan(1000); // nombres repetidos NO se fusionan: siguen siendo 1.000 filas
  });
  it('un reintento no duplica ni sobrescribe', async () => {
    const { ctx, stream } = crearCtx();
    await importarDataset(ctx, readFileSync(CSV));
    const t = ctx.db.table('solicitudes');
    const s = (await t.get('NAV-0001', 'A'))!;
    await t.put({ ...s, payload: { ...s.payload, regalo: 'Editado' } });
    const r2 = await importarDataset(ctx, readFileSync(CSV));
    await stream.drenar();
    expect(r2.ok && r2.yaImportado).toBe(true);
    expect(await t.scan()).toHaveLength(1000);
    expect((await t.get('NAV-0001', 'A'))!.payload.regalo).toBe('Editado');
  });
  it('captura el estado inicial completo en el historial y la bóveda', async () => {
    const { ctx, stream } = crearCtx();
    await importarDataset(ctx, readFileSync(CSV));
    await stream.drenar();
    const h = await ctx.db.table('historial').scan();
    expect(h.filter((x) => x.tipo === 'INSERT' && x.estado_archivo === 'ARCHIVADO' && x.autorizado)).toHaveLength(1000);
  });
});
