import { describe, expect, it } from 'vitest';
import type { Notificador } from '../src/ports';
import * as planes from '../src/services/planes';
import { entornoNormal, santa } from './helpers';

class Buzon implements Notificador {
  enviados: { asunto: string; mensaje: string; criticidad: string }[] = [];
  fallar = false;
  async publicar(n: { asunto: string; mensaje: string; criticidad: string }) {
    if (this.fallar) throw new Error('SNS caído');
    this.enviados.push(n);
  }
}

async function entorno() {
  const e = await entornoNormal();
  const b = new Buzon();
  e.ctx.notificador = b;
  const borrar = async (ids: string[]) => {
    for (const id of ids) await e.ctx.db.table('solicitudes').delete(id, 'A');
    await e.stream.drenar();
  };
  return { ...e, b, borrar };
}

describe('alertas de incidentes (Amazon SNS)', () => {
  it('un borrado masivo envía UNA alerta ALTA con los registros afectados', async () => {
    const e = await entorno();
    await e.borrar(['NAV-0002', 'NAV-0003', 'NAV-0004', 'NAV-0005']); // la 4.ª fila amplía el incidente, no repite el correo
    expect(e.b.enviados).toHaveLength(1);
    const a = e.b.enviados[0];
    expect(a.criticidad).toBe('ALTA');
    expect(a.asunto).toBe('[ALTA] North Pole: incidente - Borrado masivo');
    expect(a.mensaje).toContain('NAV-0002, NAV-0003, NAV-0004');
    expect(a.mensaje).toContain('Preparar recuperación');
  });

  it('una modificación directa avisa con criticidad MEDIA y un reporte manual también avisa', async () => {
    const e = await entorno();
    const t = e.ctx.db.table('solicitudes');
    const s = (await t.get('NAV-0010', 'A'))!;
    await t.put({ ...s, payload: { ...s.payload, regalo: 'CARBON' } });
    await e.stream.drenar();
    await planes.reportarIncidente(e.ctx, santa, { ids: ['NAV-0020'], motivo: 'Sospecha de Santa', criticidad: 'BAJA' });
    expect(e.b.enviados.map((x) => x.criticidad)).toEqual(['MEDIA', 'BAJA']);
  });

  it('si SNS falla, el incidente se registra igual', async () => {
    const e = await entorno();
    e.b.fallar = true;
    await e.borrar(['NAV-0002', 'NAV-0003', 'NAV-0004']);
    expect((await planes.listarIncidentes(e.ctx, santa)).some((i) => i.criticidad === 'ALTA')).toBe(true);
  });
});

describe('regla de borrado masivo con ventana deslizante', () => {
  it('detecta 3 borrados que cruzan el borde de un bloque de 30 s', async () => {
    const e = await entorno();
    // reloj de pruebas: 15:00:00Z es múltiplo de 30 s → borrar en :28, :31 y :33 cruza el borde
    e.avanzar(28);
    await e.borrar(['NAV-0002']);
    e.avanzar(3);
    await e.borrar(['NAV-0003']);
    e.avanzar(2);
    await e.borrar(['NAV-0004']);
    const alta = (await planes.listarIncidentes(e.ctx, santa)).filter((i) => i.criticidad === 'ALTA');
    expect(alta).toHaveLength(1);
    expect(alta[0].afectados).toEqual(['NAV-0002', 'NAV-0003', 'NAV-0004']);
    expect(e.b.enviados.filter((x) => x.criticidad === 'ALTA')).toHaveLength(1);
  });

  it('borrados separados más de 30 s no forman un incidente', async () => {
    const e = await entorno();
    await e.borrar(['NAV-0002']);
    e.avanzar(20);
    await e.borrar(['NAV-0003']);
    e.avanzar(20);
    await e.borrar(['NAV-0004']);
    expect((await planes.listarIncidentes(e.ctx, santa)).some((i) => i.criticidad === 'ALTA')).toBe(false);
  });
});
