import { describe, expect, it } from 'vitest';
import { condicion } from '../src/adapters/dynamo-db';

/** DynamoDB devuelve ValidationException si un alias de ExpressionAttributeNames/Values no se usa. */
function aliasUsados(c: ReturnType<typeof condicion>) {
  const expr = (c as any).ConditionExpression as string;
  for (const k of Object.keys((c as any).ExpressionAttributeNames ?? {})) expect(expr, `alias ${k} sin usar`).toContain(k);
  for (const k of Object.keys((c as any).ExpressionAttributeValues ?? {})) expect(expr, `valor ${k} sin usar`).toContain(k);
}

describe('condicion() para DynamoDB', () => {
  it('sin condiciones no añade nada', () => expect(condicion([])).toEqual({}));
  it('absent usa #pk', () => {
    const c = condicion([{ kind: 'absent' }]) as any;
    expect(c.ConditionExpression).toBe('attribute_not_exists(#pk)');
    aliasUsados(c);
  });
  it('eq solo no declara #pk (caso de cambiar modo, aprobar, editar, CHECK_NORMAL)', () => {
    const c = condicion([{ kind: 'eq', field: 'revision', value: 1 }]) as any;
    expect(c.ExpressionAttributeNames).not.toHaveProperty('#pk');
    aliasUsados(c);
  });
  it('rutas anidadas y valores indefinidos', () => {
    const c = condicion([
      { kind: 'eq', field: 'version', value: 3 },
      { kind: 'eq', field: 'payload.estado_entrega', value: 'Pendiente' },
      { kind: 'eq', field: 'gestion.aprobacion', value: undefined },
    ]) as any;
    expect(c.ConditionExpression).toContain('attribute_not_exists(#c2_0.#c2_1)');
    aliasUsados(c);
  });
});
