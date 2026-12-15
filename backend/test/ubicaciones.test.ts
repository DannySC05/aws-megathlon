import { describe, expect, it } from 'vitest';
import { coordenadas } from '../src/data/geo';
import { entornoNormal, ops, operador, santa } from './helpers';
import * as admin from '../src/services/admin';

describe('ubicaciones de solicitudes nuevas', () => {
  it('reconoce ciudades con tildes o mayúsculas distintas', () => {
    expect(coordenadas('Colombia', 'Bogotá')).toMatchObject({ precision: 'ciudad', lat: 4.71 });
    expect(coordenadas('España', 'MADRID')).toMatchObject({ precision: 'ciudad' });
    expect(coordenadas('Ecuador', 'Loja')).toMatchObject({ precision: 'ciudad' });
  });
  it('ciudad desconocida → centro del país; país desconocido → sin ubicación', () => {
    expect(coordenadas('Ecuador', 'Pueblito Inventado')).toMatchObject({ precision: 'pais' });
    expect(coordenadas('Atlantida', 'X')).toBeUndefined();
  });
  it('una solicitud en una ciudad nueva aparece en el mapa y en el dashboard', async () => {
    const e = await entornoNormal();
    await ops.crear(e.ctx, operador, { nombre: 'Ana', apellido: 'Paz', edad: 7, pais: 'Paraguay', ciudad: 'Asunción', regalo: 'Trineo', cantidad: 3 });
    const mapa = await ops.mapaResumen(e.ctx, santa, {});
    expect(mapa.ciudades.find((c: any) => c.pais === 'Paraguay')).toMatchObject({ solicitudes: 1, unidades: 3, precision: 'ciudad' });
    const d = await ops.dashboardOperacion(e.ctx, santa, {});
    expect(d.total).toBe(1001);
    expect(d.unidades).toBe(1191);
    expect(d.por_pais.find((p) => p.pais === 'Paraguay')).toMatchObject({ solicitudes: 1, unidades: 3 });
    expect((await ops.ubicaciones(e.ctx, santa)).find((p) => p.pais === 'Paraguay')!.ciudades).toContainEqual({ ciudad: 'Asunción', precision: 'ciudad' });
  });
});

describe('filtro por aprobación', () => {
  it('filtra antes de paginar y para todos los roles', async () => {
    const e = await entornoNormal();
    const s = await ops.crear(e.ctx, operador, { nombre: 'Ana', apellido: 'Paz', edad: 7, pais: 'Ecuador', ciudad: 'Quito', regalo: 'Trineo', cantidad: 1 });
    expect((await ops.listar(e.ctx, operador, { aprobacion: 'PENDIENTE' })).total).toBe(1);
    expect((await ops.listar(e.ctx, operador, { aprobacion: 'NO_REGISTRADA' })).total).toBe(1000);
    await admin.decidir(e.ctx, santa, s.pk, { decision: 'APROBADA', version_esperada: 1 });
    const ok = await ops.listar(e.ctx, operador, { aprobacion: 'APROBADA' });
    expect(ok.total).toBe(1);
    expect(ok.items[0].gestion_efectiva).toBe('APROBADA');
    expect((await ops.listar(e.ctx, operador, { aprobacion: 'RECHAZADA' })).total).toBe(0);
  });
});

describe('toda solicitud nueva aparece en el mapa', () => {
  const base = { nombre: 'Ana', apellido: 'Paz', edad: 7, regalo: 'Trineo', cantidad: 1 };
  it('reconoce cualquier país del mundo (español o inglés) por su centro', () => {
    expect(coordenadas('Islandia', 'Reikiavik')).toMatchObject({ precision: 'pais' });
    expect(coordenadas('Vietnam', 'Hue')).toMatchObject({ precision: 'pais' });
    expect(coordenadas('Germany', 'Bonn')).toMatchObject({ precision: 'pais' });
    expect(coordenadas('Perú', 'Lima')).toMatchObject({ precision: 'ciudad' });
  });
  it('país desconocido: exige marcar la ubicación; marcada, aparece en el mapa', async () => {
    const e = await entornoNormal();
    await expect(ops.crear(e.ctx, operador, { ...base, pais: 'Atlantida', ciudad: 'Poseidonia' })).rejects.toMatchObject({ status: 400 });
    await ops.crear(e.ctx, operador, { ...base, pais: 'Atlantida', ciudad: 'Poseidonia', ubicacion: { lat: 36.1, lon: -25.2 } });
    const c = (await ops.mapaResumen(e.ctx, santa, {})).ciudades.find((x: any) => x.ciudad === 'Poseidonia');
    expect(c).toMatchObject({ lat: 36.1, lon: -25.2, precision: 'ciudad', solicitudes: 1 });
    // la siguiente solicitud de esa ciudad ya no necesita marcarla
    await ops.crear(e.ctx, operador, { ...base, pais: 'Atlantida', ciudad: 'poseidonia' });
    expect((await ops.mapaResumen(e.ctx, santa, { pais: 'Atlantida' })).ciudades[0].solicitudes).toBe(2);
  });
  it('ciudad nueva de un país conocido: centro del país, o el punto exacto si se marca', async () => {
    const e = await entornoNormal();
    await ops.crear(e.ctx, operador, { ...base, pais: 'Ecuador', ciudad: 'Vilcabamba', ubicacion: { lat: -4.26, lon: -79.22 } });
    expect((await ops.mapaResumen(e.ctx, santa, { pais: 'Ecuador' })).ciudades.find((x: any) => x.ciudad === 'Vilcabamba')).toMatchObject({ lat: -4.26, precision: 'ciudad' });
    const ub = (await ops.ubicaciones(e.ctx, santa)).find((p) => p.pais === 'Ecuador')!;
    expect(ub.centro).toBeTruthy();
    expect(ub.ciudades).toContainEqual({ ciudad: 'Vilcabamba', precision: 'ciudad' });
  });
  it('rechaza coordenadas inválidas', async () => {
    const e = await entornoNormal();
    await expect(ops.crear(e.ctx, operador, { ...base, pais: 'Ecuador', ciudad: 'X', ubicacion: { lat: 200, lon: 0 } })).rejects.toMatchObject({ status: 400 });
  });
});
