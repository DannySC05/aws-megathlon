import { describe, expect, it } from 'vitest';
import { canonical, hashContenido, hashEditable, sha256 } from '../src/domain/hash';
import { puede, siguienteEstado } from '../src/domain/rules';
import { parsearCsv, validarCsv } from '../src/services/importacion';

const base = { id_solicitud: 'NAV-1', payload: { nombre: 'A', apellido: 'B', edad: 5, pais: 'Chile', ciudad: 'Santiago', regalo: 'Pelota', cantidad: 2, fecha_solicitud: '2026-11-01', estado_entrega: 'Pendiente' as const } };

describe('SHA-256 canónico', () => {
  it('el orden de claves no cambia la huella', () => {
    expect(sha256(canonical({ a: 1, b: { y: 1, x: [1, 2] } }))).toBe(sha256(canonical({ b: { x: [1, 2], y: 1 }, a: 1 })));
  });
  it('cambiar valor, tipo o lista modifica la huella; ausente ≠ null', () => {
    const h = hashContenido(base);
    expect(hashContenido({ ...base, payload: { ...base.payload, regalo: 'Peluche' } })).not.toBe(h);
    expect(hashContenido({ ...base, payload: { ...base.payload, edad: '5' as any } })).not.toBe(h);
    expect(canonical({ a: [1, 2] })).not.toBe(canonical({ a: [2, 1] }));
    expect(canonical({ a: null })).not.toBe(canonical({}));
  });
  it('el hash editable ignora el estado de entrega', () => {
    expect(hashEditable({ ...base, payload: { ...base.payload, estado_entrega: 'Enviado' } })).toBe(hashEditable(base));
  });
});

describe('reglas', () => {
  it('matriz de permisos', () => {
    expect(puede('ELFO_OPERADOR', 'registrar')).toBe(true);
    expect(puede('ELFO_OPERADOR', 'editar')).toBe(false);
    expect(puede('ELFO_SUPERVISOR', 'decidir')).toBe(false);
    expect(puede('ELFO_SUPERVISOR', 'eliminar')).toBe(false);
    expect(puede('SANTA', 'rescate')).toBe(true);
    expect(puede('ELFO_SUPERVISOR', 'seguridad')).toBe(false);
  });
  it('secuencia de entrega original', () => {
    expect(siguienteEstado('Pendiente')).toBe('En preparacion');
    expect(siguienteEstado('Entregado')).toBeUndefined();
  });
});

describe('CSV', () => {
  it('parsea comillas', () => expect(parsearCsv('a,"b,c"\n1,2')).toEqual([['a', 'b,c'], ['1', '2']]));
  it('rechaza duplicados, estados y encabezados inválidos', () => {
    const h = 'id_solicitud,nombre,apellido,edad,pais,ciudad,regalo,cantidad,fecha_solicitud,estado_entrega\n';
    const fila = (id: string, e = 'Pendiente') => `${id},A,B,5,Chile,Santiago,Pelota,1,2026-11-01,${e}\n`;
    expect(validarCsv(h + fila('X1') + fila('X1')).errores.map((e) => e.error)).toContain('Identificador duplicado.');
    expect(validarCsv(h + fila('X2', 'Volando')).errores[0].error).toMatch(/Estado desconocido/);
    expect(validarCsv('foo,bar\n1,2').errores[0].error).toMatch(/Encabezado/);
    expect(validarCsv(h + fila('X3')).errores).toEqual([]);
  });
});
