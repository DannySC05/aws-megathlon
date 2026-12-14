import { describe, expect, it } from 'vitest';
import { huellaPlan } from '../src/services/rescate-comun';
import { aplicarPlan } from '../src/services/recuperacion';
import * as planes from '../src/services/planes';
import * as verif from '../src/services/verificacion';
import { admin, entornoNormal, operador, ops, primeros, santa, supervisor } from './helpers';

type E = Awaited<ReturnType<typeof entornoNormal>>;
const directo = async (e: E, accion: 'eliminar' | 'modificar', ids: string[], extra: object = {}) => {
  const t = e.ctx.db.table('solicitudes');
  for (const id of ids) {
    const s = await t.get(id, 'A');
    if (accion === 'eliminar') await t.delete(id, 'A');
    else await t.put({ ...s!, payload: { ...s!.payload, ...extra } });
  }
  await e.stream.drenar();
};
/** Ataque: 3 eliminaciones (incidente ALTO) + 1 modificación directa. */
async function ataque(e: E) {
  const filas = await primeros(e.ctx, 8, (x) => x.payload.estado_entrega === 'Pendiente');
  const borrar = filas.slice(0, 3).map((x) => x.pk);
  const mod = filas[3].pk;
  const otro = filas[4].pk;
  await directo(e, 'modificar', [mod], { regalo: 'CARBON', cantidad: 9 });
  e.avanzar(1);
  await directo(e, 'eliminar', borrar);
  const inc = (await planes.listarIncidentes(e.ctx, santa)).find((i) => i.tipo === 'ELIMINACIONES_MASIVAS')!;
  return { filas, borrar, mod, otro, inc };
}
const aprobar = async (e: E, planId: string) => {
  const p = await planes.obtenerPlan(e.ctx, santa, planId);
  const r = await admin.aprobarPlan(e.ctx, santa, planId, { revision: p.revision, huella: p.huella });
  await e.wf.esperar();
  return r;
};

describe('plan → aprobación → ejecución → verificación', () => {
  it('recupera una modificación y eliminaciones desde las evidencias, con informe y SHA-256, sin tocar cambios legítimos ajenos', async () => {
    const e = await entornoNormal();
    const { borrar, mod, otro, filas, inc } = await ataque(e);
    // cambio legítimo en otra solicitud antes del rescate
    const o = (await e.ctx.db.table('solicitudes').get(otro, 'A'))!;
    const legit = await ops.editar(e.ctx, supervisor, otro, { regalo: 'Legitimo', version_esperada: o.version });
    await e.stream.drenar();
    const manual = await planes.reportarIncidente(e.ctx, santa, { ids: [mod], motivo: 'Cambio de regalo no registrado', criticidad: 'MEDIA' });
    const p1 = await planes.crearPlan(e.ctx, santa, { incidenteId: inc.id, referencia: 'HISTORIAL_PREVIO' });
    expect(p1.estado).toBe('BORRADOR');
    expect(p1.acciones.map((a: any) => a.accion)).toEqual(['RECREAR', 'RECREAR', 'RECREAR']);
    // preparar no modifica datos operativos
    expect(await e.ctx.db.table('solicitudes').get(borrar[0], 'A')).toBeUndefined();
    const p2 = await planes.crearPlan(e.ctx, santa, { incidenteId: manual.id, referencia: 'HISTORIAL_PREVIO' });
    expect(p2.acciones[0].accion).toBe('RESTAURAR');
    expect(p2.acciones[0].objetivo.payload.regalo).toBe(filas[3].payload.regalo);

    await aprobar(e, p1.id);
    await aprobar(e, p2.id);
    for (const id of borrar) {
      const r = (await e.ctx.db.table('solicitudes').get(id, 'A'))!;
      expect(r.payload).toEqual(filas.find((f) => f.pk === id).payload);
      expect(r.actualizado_por).toBe('ESCUDO');
      expect(r.operacion_id).toMatch(/^RESCATE:/);
    }
    expect((await e.ctx.db.table('solicitudes').get(mod, 'A'))!.payload.regalo).toBe(filas[3].payload.regalo);
    expect((await e.ctx.db.table('solicitudes').get(otro, 'A'))!.payload.regalo).toBe('Legitimo'); // intacto
    expect((await e.ctx.db.table('solicitudes').get(otro, 'A'))!.version).toBe(legit.version);

    const fin = await planes.obtenerPlan(e.ctx, santa, p1.id);
    expect(fin.estado).toBe('EXITO');
    expect(fin.verificacion.every((v: any) => v.resultado === 'VERIFICADA')).toBe(true);
    const rep: any = await verif.obtenerReporte(e.ctx, santa, p1.id);
    expect(rep.resultado).toBe('EXITO');
    expect(rep.resumen).toMatchObject({ recreadas: 3, conflictos: 0, difiere: 0 });
    expect(rep.aprobado_por).toBe('santa');
    // incidente resuelto; las escrituras de rescate quedan en el historial vinculadas al plan y sin generar nuevos incidentes (sin bucles)
    await e.stream.drenar();
    const incs = await planes.listarIncidentes(e.ctx, santa);
    expect(incs.find((i) => i.id === inc.id)!.estado).toBe('RESUELTO');
    expect(incs.filter((i) => i.tipo === 'ELIMINACIONES_MASIVAS')).toHaveLength(1);
    const hist = await e.ctx.db.table('historial').query(borrar[0]);
    expect(hist.find((h) => h.tipo === 'INSERT' && String(h.operacion_id).startsWith('RESCATE:'))?.autorizado).toBe(true);
  });

  it('el rescate aprobado funciona incluso en modo SEGURO', async () => {
    const e = await entornoNormal();
    const { borrar, inc } = await ataque(e);
    await admin.cambiarModo(e.ctx, santa, { modo: 'SEGURO', motivo: 'contener el incidente', revision_esperada: 2 });
    const p = await planes.crearPlan(e.ctx, santa, { incidenteId: inc.id, referencia: 'HISTORIAL_PREVIO' });
    await aprobar(e, p.id);
    expect(await e.ctx.db.table('solicitudes').get(borrar[0], 'A')).toBeTruthy();
    expect((await planes.obtenerPlan(e.ctx, santa, p.id)).estado).toBe('EXITO');
  });

  it('un cambio legítimo posterior sobre la misma solicitud es CONFLICTO (no se sobrescribe)', async () => {
    const e = await entornoNormal();
    const { mod } = await ataque(e);
    // Santa/supervisor corrige legítimamente el registro tras el sabotaje
    const s = (await e.ctx.db.table('solicitudes').get(mod, 'A'))!;
    e.avanzar(5);
    await ops.editar(e.ctx, supervisor, mod, { regalo: 'Correccion legitima', version_esperada: s.version });
    await e.stream.drenar();
    const m = await planes.reportarIncidente(e.ctx, santa, { ids: [mod], motivo: 'Cambio sospechoso previo', criticidad: 'ALTA' });
    const p = await planes.crearPlan(e.ctx, santa, { incidenteId: m.id, referencia: 'HISTORIAL_PREVIO' });
    expect(p.acciones[0]).toMatchObject({ accion: 'CONFLICTO' });
    await aprobar(e, p.id);
    expect((await e.ctx.db.table('solicitudes').get(mod, 'A'))!.payload.regalo).toBe('Correccion legitima');
    const f = await planes.obtenerPlan(e.ctx, santa, p.id);
    expect(f.recibos[0].resultado).toBe('CONFLICTO');
    expect(f.estado).toBe('FALLO');
    expect(((await verif.obtenerReporte(e.ctx, santa, p.id)) as any).resumen.conflictos).toBe(1);
  });

  it('un registro eliminado y recreado después de preparar el plan no se reemplaza', async () => {
    const e = await entornoNormal();
    const { borrar, inc } = await ataque(e);
    const p = await planes.crearPlan(e.ctx, santa, { incidenteId: inc.id, referencia: 'HISTORIAL_PREVIO' });
    const original = (await e.ctx.db.table('solicitudes').scan()).length;
    await e.ctx.db.table('solicitudes').put({ pk: borrar[0], sk: 'A', id_solicitud: borrar[0], schemaVersion: 1, payload: { nombre: 'Otro', apellido: 'Distinto', edad: 3, pais: 'Chile', ciudad: 'Lima', regalo: 'Nuevo', cantidad: 1, fecha_solicitud: '2026-12-14', estado_entrega: 'Pendiente' }, gestion: { aprobacion: 'PENDIENTE' }, version: 1, origen: 'APP', actualizado_por: 'alguien', actualizado_en: 'x', operacion_id: 'OP-9' });
    await e.stream.drenar();
    await aprobar(e, p.id);
    expect((await e.ctx.db.table('solicitudes').get(borrar[0], 'A'))!.payload.nombre).toBe('Otro');
    const f = await planes.obtenerPlan(e.ctx, santa, p.id);
    expect(f.recibos.find((r: any) => r.id === borrar[0])!.resultado).toBe('CONFLICTO');
    expect(f.recibos.filter((r: any) => r.resultado === 'RECREADA')).toHaveLength(2);
    expect(f.estado).toBe('PARCIAL');
    expect((await e.ctx.db.table('solicitudes').scan()).length).toBe(original + 3);
  });

  it('seguridad de la aprobación: solo Santa, huella exacta, revisión alterada rechazada, ejecución idempotente', async () => {
    const e = await entornoNormal();
    const { inc, borrar } = await ataque(e);
    await expect(planes.crearPlan(e.ctx, supervisor, { incidenteId: inc.id, referencia: 'HISTORIAL_PREVIO' })).rejects.toMatchObject({ status: 403 });
    await expect(planes.crearPlan(e.ctx, operador, { incidenteId: inc.id, referencia: 'CHECKPOINT' })).rejects.toMatchObject({ status: 403 });
    const p = await planes.crearPlan(e.ctx, santa, { incidenteId: inc.id, referencia: 'HISTORIAL_PREVIO' });
    await expect(admin.aprobarPlan(e.ctx, supervisor, p.id, { revision: 1, huella: p.huella })).rejects.toMatchObject({ status: 403 });
    await expect(admin.aprobarPlan(e.ctx, santa, p.id, { revision: 1, huella: 'x'.repeat(64) })).rejects.toMatchObject({ code: 'HUELLA_INVALIDA' });
    // sin aprobación el ejecutor no aplica nada
    await expect(aplicarPlan(e.ctx, p.id, 1)).rejects.toMatchObject({ code: 'REVISION_NO_AUTORIZADA' });
    // aprobar → alterar el borrador almacenado → el ejecutor rechaza la revisión
    await e.ctx.db.table('aprobaciones').put({ pk: `PLAN#${p.id}`, sk: 'REV#0001', tipo: 'PLAN', huella: p.huella, revision: 1, actor: 'santa', ts: 'x' });
    const rev = (await e.ctx.db.table('planes').get(`PLAN#${p.id}`, 'REV#0001'))!;
    const acciones = JSON.parse(JSON.stringify(rev.acciones));
    acciones[0].objetivo.payload.regalo = 'ALTERADO';
    acciones[0].objetivo_hash = 'deadbeef';
    await e.ctx.db.table('planes').put({ ...rev, acciones }); // huella almacenada igual → el recálculo no coincide
    await expect(aplicarPlan(e.ctx, p.id, 1)).rejects.toMatchObject({ code: 'REVISION_NO_AUTORIZADA' });
    expect(await e.ctx.db.table('solicitudes').get(borrar[0], 'A')).toBeUndefined();
    expect(huellaPlan(rev)).toBe(p.huella);
    // una nueva revisión invalida la aprobación anterior
    await e.ctx.db.table('planes').put(rev);
    const r2 = await planes.revisarPlan(e.ctx, santa, p.id, {});
    expect(r2.revision).toBe(2);
    expect(r2.aprobacion).toBeNull();
    await expect(admin.aprobarPlan(e.ctx, santa, p.id, { revision: 1, huella: p.huella })).rejects.toMatchObject({ code: 'REVISION_OBSOLETA' });
  });

  it('repetir la aprobación/ejecución no duplica acciones; se reconcilia la ejecución existente', async () => {
    const e = await entornoNormal();
    const { inc } = await ataque(e);
    const p = await planes.crearPlan(e.ctx, santa, { incidenteId: inc.id, referencia: 'HISTORIAL_PREVIO' });
    const a1 = await admin.aprobarPlan(e.ctx, santa, p.id, { revision: 1, huella: p.huella });
    await e.wf.esperar();
    const total = (await e.ctx.db.table('solicitudes').scan()).length;
    const a2 = await admin.aprobarPlan(e.ctx, santa, p.id, { revision: 1, huella: p.huella }).catch((x) => x);
    await e.wf.esperar();
    expect(a1.ejecucion.iniciado).toBe(true);
    expect(a2.ejecucion?.existente ?? a2.code).toBeTruthy();
    expect((await e.ctx.db.table('solicitudes').scan()).length).toBe(total);
    const r1 = await aplicarPlan(e.ctx, p.id, 1); // reejecución directa del ejecutor: reutiliza recibos
    expect(r1.resumen).toEqual({});
    const rec = (await e.ctx.db.table('planes').query(`PLAN#${p.id}`, 'REC#')).length;
    expect(rec).toBe(3);
  });

  it('referencia CHECKPOINT: restaura el valor inicial; el checkpoint alterado se rechaza como no confiable', async () => {
    const e = await entornoNormal();
    const [s] = await primeros(e.ctx, 1, (x) => x.payload.estado_entrega === 'Pendiente');
    await directo(e, 'modificar', [s.pk], { regalo: 'CARBON' });
    const m = await planes.reportarIncidente(e.ctx, santa, { ids: [s.pk], motivo: 'regalo cambiado', criticidad: 'MEDIA' });
    const ref = await planes.referencias(e.ctx, santa);
    expect(ref[0]).toMatchObject({ tipo: 'CHECKPOINT', disponible: true, validado: true });
    const p = await planes.crearPlan(e.ctx, santa, { incidenteId: m.id, referencia: 'CHECKPOINT' });
    await aprobar(e, p.id);
    expect((await e.ctx.db.table('solicitudes').get(s.pk, 'A'))!.payload.regalo).toBe(s.payload.regalo);
    const resumen = (await e.ctx.db.table('configuracion').get('LOTE', 'RESUMEN'))!;
    await e.ctx.db.table('configuracion').put({ ...resumen, checkpoint_hash: 'f'.repeat(64) });
    await expect(planes.crearPlan(e.ctx, santa, { incidenteId: m.id, referencia: 'CHECKPOINT' })).rejects.toMatchObject({ code: 'REFERENCIA_ALTERADA' });
  });
});

describe('comprobar integridad (manual)', () => {
  it('informa coincidencias, diferencias, ausentes y fuentes faltantes sin restaurar nada; solo Santa', async () => {
    const e = await entornoNormal();
    const [a, b, c] = await primeros(e.ctx, 3, (x) => x.payload.estado_entrega === 'Pendiente');
    await directo(e, 'modificar', [a.pk], { regalo: 'CARBON' });
    await directo(e, 'eliminar', [b.pk]);
    await expect(verif.comprobarIntegridad(e.ctx, supervisor, { ids: [a.pk], referencia: 'CHECKPOINT' })).rejects.toMatchObject({ status: 403 });
    const r = await verif.comprobarIntegridad(e.ctx, santa, { ids: [a.pk, b.pk, c.pk, 'NO-EXISTE'], referencia: 'CHECKPOINT' });
    const por = Object.fromEntries(r.items.map((i: any) => [i.id, i.estado]));
    expect(por).toEqual({ [a.pk]: 'DIFIERE', [b.pk]: 'AUSENTE', [c.pk]: 'COINCIDE', 'NO-EXISTE': 'FUENTE_FALTANTE' });
    expect((r.items[0].diferencias as any).regalo).toMatchObject({ actual: 'CARBON' });
    expect(r.items[0].nota).toMatch(/cambio legítimo/);
    expect(await e.ctx.db.table('solicitudes').get(b.pk, 'A')).toBeUndefined(); // no restaura
    const prot = await planes.dashboardProteccion(e.ctx, santa);
    expect(prot.integridad?.resumen).toMatchObject({ coinciden: 1, difieren: 1 });
    expect(prot.proteccion_evidencias).toBe('LOCAL_SIMULADA');
  });
});
