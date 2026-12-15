import { describe, expect, it } from 'vitest';
import * as planes from '../src/services/planes';
import { entornoNormal, ops, operador, santa, supervisor } from './helpers';

const nueva = { nombre: 'Ana', apellido: 'Paz', edad: 7, pais: 'Ecuador', ciudad: 'Quito', regalo: 'Trineo', cantidad: 1 };

describe('IDs legibles para solicitudes creadas en la app', () => {
  it('son secuenciales APP-0001, APP-0002… y distintos de NAV-', async () => {
    const e = await entornoNormal();
    const a = await ops.crear(e.ctx, operador, nueva);
    const b = await ops.crear(e.ctx, supervisor, nueva);
    expect([a.id_solicitud, b.id_solicitud]).toEqual(['APP-0001', 'APP-0002']);
  });

  it('altas simultáneas nunca repiten número', async () => {
    const e = await entornoNormal();
    const r = await Promise.all(Array.from({ length: 4 }, () => ops.crear(e.ctx, operador, nueva)));
    expect(new Set(r.map((x) => x.id_solicitud)).size).toBe(4);
  });

  it('la fecha por defecto es la de Ecuador, no la de UTC', async () => {
    const e = await entornoNormal();
    e.ctx.now = () => new Date('2026-12-15T01:30:00Z'); // 14-dic 20:30 en Guayaquil
    const s = await ops.crear(e.ctx, operador, nueva);
    expect(s.payload.fecha_solicitud).toBe('2026-12-14');
  });
});

describe('planes e incidentes legibles', () => {
  it('planes PLAN-0001, PLAN-0002 e incidentes numerados por orden de detección', async () => {
    const e = await entornoNormal();
    const i1 = await planes.reportarIncidente(e.ctx, santa, { ids: ['NAV-0001'], motivo: 'Primera sospecha', criticidad: 'BAJA' });
    e.avanzar(5);
    const i2 = await planes.reportarIncidente(e.ctx, santa, { ids: ['NAV-0002'], motivo: 'Segunda sospecha', criticidad: 'BAJA' });
    expect([i1.numero, i2.numero]).toEqual([1, 2]);
    const p1 = await planes.crearPlan(e.ctx, santa, { ids: ['NAV-0001'], referencia: 'CHECKPOINT' });
    const p2 = await planes.crearPlan(e.ctx, santa, { ids: ['NAV-0002'], referencia: 'CHECKPOINT' });
    expect([p1.id, p2.id]).toEqual(['PLAN-0001', 'PLAN-0002']);
    expect((await planes.listarPlanes(e.ctx, santa)).map((p) => p.id).sort()).toEqual(['PLAN-0001', 'PLAN-0002']);
  });
});
