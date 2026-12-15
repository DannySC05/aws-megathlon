import { describe, expect, it } from 'vitest';
import * as auto from '../src/services/autoproteccion';
import * as planes from '../src/services/planes';
import { entornoNormal, operador, ops, primeros, santa } from './helpers';

type E = Awaited<ReturnType<typeof entornoNormal>>;
const borrarDirecto = async (e: E, ids: string[]) => {
  for (const id of ids) await e.ctx.db.table('solicitudes').delete(id, 'A');
  await e.stream.drenar();
  await e.wf.esperar();
};
const filas = (e: E, n: number) => primeros(e.ctx, n, (x) => x.payload.estado_entrega === 'Pendiente');

describe('autoprotección parametrizable', () => {
  it('solo Santa cambia la configuración; por defecto contiene y no recupera', async () => {
    const e = await entornoNormal({ contener: true, recuperar: false });
    await expect(auto.cambiarAuto(e.ctx, operador, { recuperar: true })).rejects.toThrow();
    expect(await auto.leerAuto(e.ctx)).toMatchObject({ contener: true, recuperar: false });
    const nuevo = await auto.cambiarAuto(e.ctx, santa, { recuperar: true });
    expect(nuevo).toMatchObject({ contener: true, recuperar: true });
    await expect(auto.cambiarAuto(e.ctx, santa, {})).rejects.toThrow();
  });

  it('contención: un incidente ALTA activa solo el modo SEGURO y la app deja de escribir', async () => {
    const e = await entornoNormal({ contener: true, recuperar: false });
    const f = await filas(e, 3);
    await borrarDirecto(e, f.map((x) => x.pk));
    const modo = await e.ctx.db.table('configuracion').get('MODO', 'A');
    expect(modo).toMatchObject({ modo: 'SEGURO', actor: 'ESCUDO' });
    expect(modo!.motivo).toContain('Contención automática');
    await expect(ops.crear(e.ctx, santa, { nombre: 'A', apellido: 'B', edad: 8, pais: 'Ecuador', ciudad: 'Quito', regalo: 'Bici', cantidad: 1 })).rejects.toMatchObject({ code: 'MODO_SEGURO' });
    // sin recuperación automática: nada se restaura solo
    expect(await e.ctx.db.table('solicitudes').get(f[0].pk, 'A')).toBeUndefined();
  });

  it('con la contención desactivada el modo no cambia', async () => {
    const e = await entornoNormal({ contener: false, recuperar: false });
    await borrarDirecto(e, (await filas(e, 3)).map((x) => x.pk));
    expect((await e.ctx.db.table('configuracion').get('MODO', 'A'))!.modo).toBe('NORMAL');
  });

  it('recuperación automática: una eliminación individual se recrea sin aprobación manual', async () => {
    const e = await entornoNormal({ contener: false, recuperar: true });
    const [f] = await filas(e, 1);
    await borrarDirecto(e, [f.pk]);
    const r = (await e.ctx.db.table('solicitudes').get(f.pk, 'A'))!;
    expect(r.payload).toEqual(f.payload);
    expect(r.actualizado_por).toBe('ESCUDO');
    const lista = await planes.listarPlanes(e.ctx, santa);
    expect(lista).toHaveLength(1);
    const plan = await planes.obtenerPlan(e.ctx, santa, lista[0].id);
    expect(plan.aprobacion?.aprobado_por).toBe('ESCUDO');
    expect(plan.estado).toBe('EXITO');
  });

  it('recuperación automática: un borrado masivo se recrea y el incidente queda RESUELTO', async () => {
    const e = await entornoNormal({ contener: true, recuperar: true });
    const f = await filas(e, 4);
    const ids = f.slice(0, 3).map((x) => x.pk);
    await borrarDirecto(e, ids);
    for (const x of f.slice(0, 3)) expect((await e.ctx.db.table('solicitudes').get(x.pk, 'A'))!.payload).toEqual(x.payload);
    const inc = (await planes.listarIncidentes(e.ctx, santa)).find((i) => i.tipo === 'ELIMINACIONES_MASIVAS')!;
    expect(inc.estado).toBe('RESUELTO');
    // la contención sigue activa hasta que Santa la revise
    expect((await e.ctx.db.table('configuracion').get('MODO', 'A'))!.modo).toBe('SEGURO');
  });

  it('con la recuperación desactivada no se restaura nada', async () => {
    const e = await entornoNormal({ contener: false, recuperar: false });
    const [f] = await filas(e, 1);
    await borrarDirecto(e, [f.pk]);
    expect(await e.ctx.db.table('solicitudes').get(f.pk, 'A')).toBeUndefined();
    expect(await planes.listarPlanes(e.ctx, santa)).toHaveLength(0);
  });

  it('el tablero de protección informa la configuración y las ciudades atacadas', async () => {
    const e = await entornoNormal({ contener: true, recuperar: false });
    const f = await filas(e, 3);
    await borrarDirecto(e, f.map((x) => x.pk));
    const d: any = await planes.dashboardProteccion(e.ctx, santa);
    expect(d.autoproteccion).toMatchObject({ contener: true, recuperar: false });
    expect(d.ataques.length).toBeGreaterThan(0);
    expect(d.ataques[0]).toMatchObject({ estado: 'ABIERTO' });
    expect(typeof d.ataques[0].lat).toBe('number');
  });

  it('Santa ajusta el umbral: con 1, una sola eliminación abre un incidente ALTA', async () => {
    const e = await entornoNormal({ contener: false, recuperar: false });
    await expect(auto.cambiarAuto(e.ctx, santa, { umbral: 0 })).rejects.toThrow();
    await auto.cambiarAuto(e.ctx, santa, { umbral: 1 });
    const [f] = await filas(e, 1);
    await borrarDirecto(e, [f.pk]);
    expect((await planes.listarIncidentes(e.ctx, santa)).some((i) => i.criticidad === 'ALTA')).toBe(true);
  });
});
