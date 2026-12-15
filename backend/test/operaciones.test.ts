import { describe, expect, it } from 'vitest';
import { gestionDe } from '../src/services/common';
import { admin, crearCtx, entornoNormal, operador, ops, primeros, santa, supervisor } from './helpers';
import { readFileSync } from 'node:fs';
import { importarDataset } from '../src/services/importacion';
import { CSV } from './helpers';

const nueva = { nombre: 'Luz', apellido: 'Vera', edad: 7, pais: 'Ecuador', ciudad: 'Quito', regalo: 'Pelota', cantidad: 2 };
const rechaza = async (p: Promise<unknown>, status: number, codigo?: string) => {
  await expect(p).rejects.toMatchObject(codigo ? { status, code: codigo } : { status });
};

describe('lote y modo', () => {
  it('NORMAL no se abre sin la validación de Santa; validar no cambia estados ni fabrica decisiones', async () => {
    const e = crearCtx();
    await importarDataset(e.ctx, readFileSync(CSV));
    await e.stream.drenar();
    await rechaza(admin.cambiarModo(e.ctx, santa, { modo: 'NORMAL', motivo: 'probando', revision_esperada: 1 }), 409, 'LOTE_SIN_VALIDAR');
    await rechaza(ops.crear(e.ctx, operador, nueva), 423, 'MODO_SEGURO'); // arranca SEGURO
    const antes = await e.ctx.db.table('solicitudes').scan();
    const v = await admin.validarLote(e.ctx, santa);
    expect(v.validado).toBe(true);
    expect(v.verificaciones.every((x) => x.ok)).toBe(true);
    expect(await e.ctx.db.table('solicitudes').scan()).toEqual(antes);
    const ind = (await e.ctx.db.table('aprobaciones').scan()).filter((i) => i.pk.startsWith('SOLICITUD#'));
    expect(ind).toHaveLength(0);
    await admin.cambiarModo(e.ctx, santa, { modo: 'NORMAL', motivo: 'ya validado', revision_esperada: 1 });
    expect((await ops.modoActual(e.ctx, santa)).modo).toBe('NORMAL');
  });
  it('un elfo no puede cambiar el modo ni validar el lote', async () => {
    const e = await entornoNormal();
    await rechaza(admin.cambiarModo(e.ctx, supervisor, { modo: 'SEGURO', motivo: 'no debería', revision_esperada: 2 }), 403);
    await rechaza(admin.validarLote(e.ctx, operador), 403);
  });
  it('SEGURO bloquea escrituras ordinarias de los tres roles, incluidas las decisiones de Santa; las consultas siguen', async () => {
    const e = await entornoNormal();
    const [s] = await primeros(e.ctx, 1, (x) => x.payload.estado_entrega === 'Pendiente');
    const modo = await admin.cambiarModo(e.ctx, santa, { modo: 'SEGURO', motivo: 'contención de prueba', revision_esperada: 2 });
    expect(modo.modo).toBe('SEGURO');
    await rechaza(ops.crear(e.ctx, operador, nueva), 423, 'MODO_SEGURO');
    await rechaza(ops.editar(e.ctx, supervisor, s.pk, { regalo: 'X', version_esperada: s.version }), 423, 'MODO_SEGURO');
    await rechaza(ops.actualizarEntrega(e.ctx, supervisor, s.pk, { estado: 'En preparacion', version_esperada: s.version }), 423, 'MODO_SEGURO');
    await rechaza(admin.decidir(e.ctx, santa, s.pk, { decision: 'APROBADA', version_esperada: s.version }), 423, 'MODO_SEGURO');
    await rechaza(admin.eliminar(e.ctx, santa, s.pk, { motivo: 'prueba de modo', version_esperada: s.version }), 423, 'MODO_SEGURO');
    expect((await ops.listar(e.ctx, operador, {})).total).toBe(1000);
  });
  it('sin elemento de control (ausencia/error) se rechaza la escritura', async () => {
    const e = await entornoNormal();
    await e.ctx.db.table('configuracion').delete('MODO', 'A');
    await rechaza(ops.crear(e.ctx, operador, nueva), 423, 'MODO_SEGURO');
  });
  it('cambio de modo con revisión obsoleta falla', async () => {
    const e = await entornoNormal();
    await rechaza(admin.cambiarModo(e.ctx, santa, { modo: 'SEGURO', motivo: 'revisión vieja', revision_esperada: 1 }), 409, 'CONFLICTO_REVISION');
  });
});

describe('roles y reglas de negocio', () => {
  it('flujo operador → supervisor → Santa y rechazos por rol', async () => {
    const e = await entornoNormal();
    const s = await ops.crear(e.ctx, operador, nueva);
    expect(s.id_solicitud).toMatch(/^APP-\d{4}$/);
    expect(s.payload.estado_entrega).toBe('Pendiente');
    expect(s.gestion.aprobacion).toBe('PENDIENTE');
    // el operador no edita, ni avanza, ni aprueba, ni siquiera sobre su propia solicitud
    await rechaza(ops.editar(e.ctx, operador, s.pk, { regalo: 'X', version_esperada: 1 }), 403);
    await rechaza(ops.actualizarEntrega(e.ctx, operador, s.pk, { estado: 'En preparacion', version_esperada: 1 }), 403);
    await rechaza(admin.decidir(e.ctx, operador, s.pk, { decision: 'APROBADA', version_esperada: 1 }), 403);
    // el supervisor edita pero no aprueba ni elimina
    const ed = await ops.editar(e.ctx, supervisor, s.pk, { regalo: 'Bicicleta', version_esperada: 1 });
    expect(ed.payload.regalo).toBe('Bicicleta');
    await rechaza(admin.decidir(e.ctx, supervisor, s.pk, { decision: 'APROBADA', version_esperada: 2 }), 403);
    await rechaza(admin.eliminar(e.ctx, supervisor, s.pk, { motivo: 'no puede eliminar', version_esperada: 2 }), 403);
    // sin aprobación individual no hay logística
    await rechaza(ops.actualizarEntrega(e.ctx, supervisor, s.pk, { estado: 'En preparacion', version_esperada: 2 }), 409, 'SIN_APROBACION');
    const ap = await admin.decidir(e.ctx, santa, s.pk, { decision: 'APROBADA', version_esperada: 2 });
    expect(ap.gestion.aprobacion).toBe('APROBADA');
    const av = await ops.actualizarEntrega(e.ctx, supervisor, s.pk, { estado: 'En preparacion', version_esperada: 3 });
    expect(av.payload.estado_entrega).toBe('En preparacion');
    await rechaza(ops.actualizarEntrega(e.ctx, supervisor, s.pk, { estado: 'Entregado', version_esperada: 4 }), 400); // salto inválido
    // un supervisor no consulta incidentes
    const { listarIncidentes } = await import('../src/services/planes');
    await rechaza(listarIncidentes(e.ctx, supervisor), 403);
    await rechaza(listarIncidentes(e.ctx, operador), 403);
  });
  it('editar una importada la pasa a aprobación individual; PENDIENTE no hereda el permiso del lote', async () => {
    const e = await entornoNormal();
    const [s] = await primeros(e.ctx, 1, (x) => x.payload.estado_entrega === 'Pendiente');
    expect(await gestionDe(e.ctx, s)).toBe('NO_REGISTRADA'); // el lote validado habilita seguir gestionando
    const ed = await ops.editar(e.ctx, supervisor, s.pk, { regalo: 'Guitarra', version_esperada: s.version });
    expect(await gestionDe(e.ctx, ed)).toBe('PENDIENTE');
    await rechaza(ops.actualizarEntrega(e.ctx, supervisor, s.pk, { estado: 'En preparacion', version_esperada: ed.version }), 409, 'SIN_APROBACION');
  });
  it('una etiqueta manipulada (lote_id / aprobacion en la fila) no autoriza nada', async () => {
    const e = await entornoNormal();
    const n = await ops.crear(e.ctx, operador, nueva);
    const t = e.ctx.db.table('solicitudes');
    await t.put({ ...n, gestion: { aprobacion: 'APROBADA', lote_id: 'LOTE-INICIAL' }, version: 2 });
    expect(await gestionDe(e.ctx, (await t.get(n.pk, 'A')) as any)).toBe('PENDIENTE');
    await rechaza(ops.actualizarEntrega(e.ctx, supervisor, n.pk, { estado: 'En preparacion', version_esperada: 2 }), 409, 'SIN_APROBACION');
    // y modificar el contenido de una importada directamente invalida su pertenencia al lote
    const [s] = await primeros(e.ctx, 1, (x) => x.origen === 'IMPORTACION' && x.payload.estado_entrega === 'Pendiente');
    await t.put({ ...s, payload: { ...s.payload, regalo: 'Manipulado' } });
    expect(await gestionDe(e.ctx, (await t.get(s.pk, 'A')) as any)).toBe('PENDIENTE');
  });
  it('reabrir solo con entrega Pendiente; eliminar exige motivo, versión y tombstone; APROBADA se reabre antes', async () => {
    const e = await entornoNormal();
    const s = await ops.crear(e.ctx, operador, nueva);
    const ap = await admin.decidir(e.ctx, santa, s.pk, { decision: 'APROBADA', version_esperada: 1 });
    await rechaza(admin.eliminar(e.ctx, santa, s.pk, { motivo: 'prueba', version_esperada: ap.version }), 409, 'DECISION_VIGENTE');
    await rechaza(ops.editar(e.ctx, supervisor, s.pk, { regalo: 'X', version_esperada: ap.version }), 409, 'DECISION_VIGENTE');
    const re = await admin.reabrir(e.ctx, santa, s.pk, { version_esperada: ap.version });
    await rechaza(admin.eliminar(e.ctx, santa, s.pk, { motivo: 'x', version_esperada: re.version }), 400);
    await rechaza(admin.eliminar(e.ctx, santa, s.pk, { motivo: 'duplicada por error', version_esperada: 1 }), 409, 'CONFLICTO_VERSION');
    expect(await admin.eliminar(e.ctx, santa, s.pk, { motivo: 'duplicada por error', version_esperada: re.version })).toEqual({ eliminada: s.pk });
    expect(await e.ctx.db.table('aprobaciones').get(`ELIMINACION#${s.pk}`, 'A')).toBeTruthy();
    // con entrega distinta de Pendiente no se reabre ni se elimina
    const [en] = await primeros(e.ctx, 1, (x) => x.payload.estado_entrega === 'Enviado');
    await rechaza(admin.eliminar(e.ctx, santa, en.pk, { motivo: 'no procede', version_esperada: en.version }), 409, 'ESTADO_NO_PERMITIDO');
  });
  it('dashboard: conteos del dataset conocido, unidades y 5 % entregado; filtros por país', async () => {
    const e = await entornoNormal();
    const d = await ops.dashboardOperacion(e.ctx, operador, {});
    expect(d.total).toBe(1000);
    expect(d.unidades).toBe(1188);
    expect(d.por_estado).toEqual({ Pendiente: 250, 'En preparacion': 300, 'Listo para envio': 250, Enviado: 150, Entregado: 50 });
    expect(d.entregado_pct).toBe(5);
    const ec = await ops.dashboardOperacion(e.ctx, operador, { pais: 'Ecuador' });
    expect(ec.por_estado.Pendiente + ec.por_estado.Entregado).toBeGreaterThan(0);
    expect(Object.values(ec.por_estado).reduce((a, b) => a + b, 0)).toBe(93);
  });
  it('mapa: 44 ciudades con coordenadas y ninguna sin ubicación; el filtro por estado actualiza conteos', async () => {
    const e = await entornoNormal();
    const m = await ops.mapaResumen(e.ctx, operador, {});
    expect(m.ciudades).toHaveLength(44);
    expect(m.sin_ubicacion).toHaveLength(0);
    expect(m.ciudades.reduce((a: number, c: any) => a + c.solicitudes, 0)).toBe(1000);
    const f = await ops.mapaResumen(e.ctx, operador, { estado: 'Entregado' });
    expect(f.ciudades.reduce((a: number, c: any) => a + c.solicitudes, 0)).toBe(50);
  });
  it('listar: búsqueda, filtros, orden y paginación', async () => {
    const e = await entornoNormal();
    const p = await ops.listar(e.ctx, operador, { page: 2, pageSize: 10, estado: 'Enviado', orden: 'edad:desc' });
    expect(p.total).toBe(150);
    expect(p.items).toHaveLength(10);
    expect(p.items[0].payload.edad).toBeGreaterThanOrEqual(p.items[9].payload.edad);
    const q = await ops.listar(e.ctx, operador, { q: 'NAV-0001' });
    expect(q.items.map((i) => i.id_solicitud)).toContain('NAV-0001');
  });
});
