import { describe, expect, it } from 'vitest';
import { procesarEvento, estadoCaptura } from '../src/services/captura';
import { listarIncidentes } from '../src/services/planes';
import { admin, entornoNormal, ops, primeros, santa } from './helpers';

const sabotear = async (e: Awaited<ReturnType<typeof entornoNormal>>, accion: string, ids: string[], extra: object = {}) => {
  const t = e.ctx.db.table('solicitudes');
  for (const id of ids) {
    const s = await t.get(id, 'A');
    if (accion === 'eliminar') await t.delete(id, 'A');
    else await t.put({ ...s!, payload: { ...s!.payload, ...extra } }); // escritura directa: sin version ni operacion_id
  }
  await e.stream.drenar();
};

describe('captura y detector', () => {
  it('conserva evidencia de una modificación directa y una eliminación sin depender de la API', async () => {
    const e = await entornoNormal();
    const [a, b] = await primeros(e.ctx, 2);
    await sabotear(e, 'modificar', [a.pk], { regalo: 'CARBON' });
    await sabotear(e, 'eliminar', [b.pk]);
    const ha = (await e.ctx.db.table('historial').query(a.pk)).find((h) => h.tipo === 'MODIFY')!;
    const hb = (await e.ctx.db.table('historial').query(b.pk)).find((h) => h.tipo === 'REMOVE')!;
    expect(ha.autorizado).toBe(false);
    expect(ha.cambios.regalo.despues).toBe('CARBON');
    expect(ha.estado_archivo).toBe('ARCHIVADO');
    expect(hb.antes.payload.regalo).toBe(b.payload.regalo);
    const ev = await e.ctx.evidence.getJson<any>('boveda', hb.evidencia);
    expect(ev.antes.id_solicitud).toBe(b.pk);
    // incidente MEDIA por la modificación sospechosa
    const inc = await listarIncidentes(e.ctx, santa);
    expect(inc.find((i) => i.afectados.includes(a.pk))).toMatchObject({ criticidad: 'MEDIA', tipo: 'MODIFICACION_SOSPECHOSA' });
  });
  it('tres eliminaciones distintas en la ventana → incidente ALTO; dos no; las autorizadas (tombstone) no cuentan', async () => {
    const e = await entornoNormal();
    const ids = (await primeros(e.ctx, 6, (x) => x.payload.estado_entrega === 'Pendiente')).map((x) => x.pk);
    await sabotear(e, 'eliminar', ids.slice(0, 2));
    expect((await listarIncidentes(e.ctx, santa)).filter((i) => i.tipo === 'ELIMINACIONES_MASIVAS')).toHaveLength(0);
    // eliminación legítima (Santa, con motivo): deja tombstone y NO suma
    const legit = (await e.ctx.db.table('solicitudes').get(ids[2], 'A'))!;
    await admin.eliminar(e.ctx, santa, ids[2], { motivo: 'solicitud duplicada', version_esperada: legit.version });
    await e.stream.drenar();
    expect((await listarIncidentes(e.ctx, santa)).filter((i) => i.tipo === 'ELIMINACIONES_MASIVAS')).toHaveLength(0);
    await sabotear(e, 'eliminar', [ids[3]]);
    const inc = (await listarIncidentes(e.ctx, santa)).filter((i) => i.tipo === 'ELIMINACIONES_MASIVAS');
    expect(inc).toHaveLength(1);
    expect(inc[0].criticidad).toBe('ALTA');
    expect(inc[0].afectados).toEqual([ids[0], ids[1], ids[3]].sort());
    expect(inc[0].motivo).toMatch(/umbral 3/);
  });
  it('eliminaciones fuera de la ventana de 30 s no se agrupan', async () => {
    const e = await entornoNormal();
    const ids = (await primeros(e.ctx, 3)).map((x) => x.pk);
    for (const id of ids) {
      await sabotear(e, 'eliminar', [id]);
      e.avanzar(31);
    }
    expect((await listarIncidentes(e.ctx, santa)).filter((i) => i.tipo === 'ELIMINACIONES_MASIVAS')).toHaveLength(0);
  });
  it('los cambios de la aplicación son autorizados y no generan incidentes', async () => {
    const e = await entornoNormal();
    const [s] = await primeros(e.ctx, 1, (x) => x.payload.estado_entrega === 'Pendiente');
    await ops.editar(e.ctx, { sub: 'x', usuario: 'supervisor', rol: 'ELFO_SUPERVISOR' }, s.pk, { regalo: 'Libro', version_esperada: s.version });
    await e.stream.drenar();
    expect(await listarIncidentes(e.ctx, santa)).toHaveLength(0);
    const h = (await e.ctx.db.table('historial').query(s.pk)).filter((x) => x.tipo === 'MODIFY');
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ autorizado: true, actor: 'supervisor' });
  });
  it('repetir un evento no duplica evidencias, contadores ni incidentes', async () => {
    const e = await entornoNormal();
    const ids = (await primeros(e.ctx, 3)).map((x) => x.pk);
    const antes = await Promise.all(ids.map((i) => e.ctx.db.table('solicitudes').get(i, 'A')));
    await sabotear(e, 'eliminar', ids);
    const evs = (await Promise.all(ids.map((i) => e.ctx.db.table('historial').query(i)))).flat().filter((h) => h.tipo === 'REMOVE');
    const nHist = (await e.ctx.db.table('historial').scan()).length;
    const nInc = (await e.ctx.db.table('incidentes').scan()).length;
    for (const h of evs) {
      const r = await procesarEvento(e.ctx, { eventId: h.eventId, kind: 'REMOVE', id: h.pk, ts: h.ts, antes: antes[ids.indexOf(h.pk)]! });
      expect(r.historial).toBe('DUPLICADO');
    }
    expect((await e.ctx.db.table('historial').scan()).length).toBe(nHist);
    expect((await e.ctx.db.table('incidentes').scan()).length).toBe(nInc);
  });
  it('un fallo entre fases (S3 caído) deja el evento pendiente y se reanuda sin omitir ni duplicar', async () => {
    const e = await entornoNormal();
    const [s] = await primeros(e.ctx, 1);
    const real = e.ctx.evidence.putJson.bind(e.ctx.evidence);
    let falla = true;
    (e.ctx.evidence as any).putJson = async (...a: Parameters<typeof real>) => {
      if (falla) throw new Error('S3 no disponible');
      return real(...a);
    };
    const ev = { eventId: '000000000999-test', kind: 'MODIFY' as const, id: s.pk, ts: new Date(e.ctx.now()).toISOString(), antes: s, despues: { ...s, payload: { ...s.payload, regalo: 'X' } } };
    await expect(procesarEvento(e.ctx, ev)).rejects.toThrow('S3 no disponible');
    const pend = await e.ctx.db.table('historial').get(s.pk, `${ev.ts}#${ev.eventId}`);
    expect(pend!.estado_archivo).toBe('PENDIENTE'); // no se declara evidencia archivada
    expect((await estadoCaptura(e.ctx)).estado).toBe('PROCESANDO');
    e.avanzar(120);
    expect((await estadoCaptura(e.ctx)).estado).toBe('RETRASADA'); // visible: no se declara integridad completa
    falla = false;
    const r = await procesarEvento(e.ctx, ev); // reintento de Lambda
    expect(r).toMatchObject({ historial: 'DUPLICADO', archivo: 'ARCHIVADO' });
    expect((await estadoCaptura(e.ctx)).estado).toBe('OPERATIVA');
    expect((await e.ctx.db.table('historial').query(s.pk)).filter((h) => h.eventId === ev.eventId)).toHaveLength(1);
  });
});
