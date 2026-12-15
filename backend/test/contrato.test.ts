import { describe, expect, it } from 'vitest';
import { LocalEvidence } from '../src/adapters/local-evidence';
import { MemoryDb } from '../src/adapters/memory-db';
import { DynamoDb, condicion } from '../src/adapters/dynamo-db';
import { autenticar, gruposDe } from '../src/auth';
import { CondFailed, type Db, type Evidence } from '../src/ports';

/** Contrato que TODO adaptador de Db debe cumplir (memoria hoy; DynamoDB Local/real si hay DYNAMODB_ENDPOINT). */
export function contratoDb(nombre: string, fabrica: () => Db, omitir = false) {
  describe.skipIf(omitir)(`contrato Db · ${nombre}`, () => {
    it('put condicionado: absent / present / eq anidado', async () => {
      const t = fabrica().table('solicitudes');
      await t.put({ pk: 'a', sk: 'A', version: 1, payload: { regalo: 'x' } }, [{ kind: 'absent' }]);
      await expect(t.put({ pk: 'a', sk: 'A', version: 2 }, [{ kind: 'absent' }])).rejects.toBeInstanceOf(CondFailed);
      await t.put({ pk: 'a', sk: 'A', version: 2, payload: { regalo: 'y' } }, [{ kind: 'eq', field: 'payload.regalo', value: 'x' }]);
      await expect(t.put({ pk: 'a', sk: 'A', version: 3 }, [{ kind: 'eq', field: 'version', value: 1 }])).rejects.toBeInstanceOf(CondFailed);
      await expect(t.put({ pk: 'zz', sk: 'A' }, [{ kind: 'present' }])).rejects.toBeInstanceOf(CondFailed);
      expect((await t.get('a', 'A'))!.version).toBe(2);
    });
    it('query por prefijo ordenada, scan y delete condicionado', async () => {
      const t = fabrica().table('historial');
      for (const sk of ['2', '1', 'X3']) await t.put({ pk: 'p', sk });
      expect((await t.query('p')).map((i) => i.sk)).toEqual(['1', '2', 'X3']);
      expect((await t.query('p', 'X')).map((i) => i.sk)).toEqual(['X3']);
      await expect(t.delete('p', '1', [{ kind: 'eq', field: 'v', value: 9 }])).rejects.toBeInstanceOf(CondFailed);
      await t.delete('p', '1');
      expect(await t.scan()).toHaveLength(2);
    });
    it('transact es atómica: si una condición falla no se aplica nada', async () => {
      const db = fabrica();
      await db.table('configuracion').put({ pk: 'MODO', sk: 'A', modo: 'SEGURO' });
      await expect(
        db.transact([
          { t: 'solicitudes', op: 'put', item: { pk: 'n', sk: 'A' } },
          { t: 'configuracion', op: 'check', key: { pk: 'MODO', sk: 'A' }, cond: [{ kind: 'eq', field: 'modo', value: 'NORMAL' }] },
        ]),
      ).rejects.toBeInstanceOf(CondFailed);
      expect(await db.table('solicitudes').get('n', 'A')).toBeUndefined();
      await db.table('configuracion').put({ pk: 'MODO', sk: 'A', modo: 'NORMAL' });
      await db.transact([
        { t: 'solicitudes', op: 'put', item: { pk: 'n', sk: 'A' } },
        { t: 'configuracion', op: 'check', key: { pk: 'MODO', sk: 'A' }, cond: [{ kind: 'eq', field: 'modo', value: 'NORMAL' }] },
        { t: 'aprobaciones', op: 'put', item: { pk: 'ELIMINACION#n', sk: 'A' } },
      ]);
      expect(await db.table('solicitudes').get('n', 'A')).toBeTruthy();
    });
  });
}

export function contratoEvidencia(nombre: string, fabrica: () => Evidence) {
  describe(`contrato Evidence · ${nombre}`, () => {
    it('cada escritura crea una versión; la versión anterior sigue recuperable por VersionId', async () => {
      const ev = fabrica();
      const v1 = await ev.putJson('boveda', 'k/a.json', { n: 1 });
      const v2 = await ev.putJson('boveda', 'k/a.json', { n: 2 });
      expect(v1.versionId).not.toBe(v2.versionId);
      expect(await ev.getJson('boveda', v1)).toEqual({ n: 1 });
      expect(await ev.getJson('boveda', { key: 'k/a.json' })).toEqual({ n: 2 });
      expect(await ev.getJson('boveda', { key: 'no-existe' })).toBeUndefined();
    });
  });
}

contratoDb('MemoryDb', () => new MemoryDb());
contratoEvidencia('LocalEvidence', () => new LocalEvidence());
// DynamoDB real/Local: DYNAMODB_ENDPOINT=http://localhost:8000 con las 6 tablas creadas (docs/PRUEBAS.md)
contratoDb('DynamoDb', () => new DynamoDb({ solicitudes: 'T_sol', historial: 'T_his', incidentes: 'T_inc', planes: 'T_pla', aprobaciones: 'T_apr', configuracion: 'T_cfg' }), !process.env.DYNAMODB_ENDPOINT);

describe('traducción de condiciones a DynamoDB', () => {
  it('construye ConditionExpression con alias para rutas anidadas', () => {
    const c: any = condicion([{ kind: 'eq', field: 'payload.estado_entrega', value: 'Pendiente' }, { kind: 'absent' }]);
    expect(c.ConditionExpression).toBe('#c0_0.#c0_1 = :v0 AND attribute_not_exists(#pk)');
    expect(c.ExpressionAttributeNames['#c0_1']).toBe('estado_entrega');
    expect(c.ExpressionAttributeValues[':v0']).toBe('Pendiente');
    expect(condicion(undefined)).toEqual({});
  });
});

describe('autenticación', () => {
  it('local: solo usuarios de desarrollo; en AWS no se aceptan', () => {
    expect(autenticar({ entorno: 'local', authorization: 'Bearer dev:santa' }).rol).toBe('SANTA');
    expect(() => autenticar({ entorno: 'local', authorization: 'Bearer dev:grinch' })).toThrow();
    expect(() => autenticar({ entorno: 'aws', authorization: 'Bearer dev:santa' })).toThrow();
  });
  it('Cognito: grupos del access token con prioridad SANTA > SUPERVISOR > OPERADOR; sin grupo → 403; id token rechazado', () => {
    expect(autenticar({ entorno: 'aws', claims: { sub: '1', username: 'ana', token_use: 'access', 'cognito:groups': '[ELFO_OPERADOR ELFO_SUPERVISOR]' } }).rol).toBe('ELFO_SUPERVISOR');
    expect(gruposDe(['SANTA'])).toEqual(['SANTA']);
    expect(() => autenticar({ entorno: 'aws', claims: { sub: '1', token_use: 'access' } })).toThrow(/grupo/);
    const id = autenticar({ entorno: 'aws', claims: { sub: '1', email: 'santa@np.com', token_use: 'id', 'cognito:groups': ['SANTA'] } });
    expect(id).toMatchObject({ rol: 'SANTA', usuario: 'santa@np.com' });
    expect(() => autenticar({ entorno: 'aws', claims: { sub: '1', token_use: 'refresh', 'cognito:groups': ['SANTA'] } })).toThrow(/no válido/);
    expect(() => autenticar({ entorno: 'aws' })).toThrow();
  });
});
