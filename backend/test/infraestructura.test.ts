import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RUTAS } from '../src/router';

const plantilla = readFileSync(join(__dirname, '..', '..', 'infraestructura', 'template.yaml'), 'utf8');

/** Corta el bloque de recursos de una función para comprobar sus eventos. */
function bloque(fn: string): string {
  const i = plantilla.indexOf(`\n  ${fn}:\n`);
  expect(i, `no existe ${fn}`).toBeGreaterThan(-1);
  const sig = plantilla.slice(i + 1).search(/\n  [A-Z][A-Za-z]+:\n/);
  return plantilla.slice(i, sig === -1 ? undefined : i + 1 + sig);
}

describe('plantilla SAM ↔ tabla de rutas', () => {
  const grupos = { operaciones: 'OperacionesFn', administracion: 'AdministracionFn', planes: 'PlanesFn', verificacion: 'VerificacionFn' } as const;
  for (const [grupo, fn] of Object.entries(grupos)) {
    it(`${fn} expone exactamente las rutas del grupo ${grupo}`, () => {
      const texto = bloque(fn);
      const esperadas = RUTAS.filter((r) => r.grupo === grupo).map((r) => `Path: /api/v1${r.ruta.replace(/:(\w+)/g, '{$1}')}\n            Method: ${r.metodo}`);
      for (const e of esperadas) expect(texto).toContain(e);
      const encontradas = [...texto.matchAll(/Path: (\S+)\n\s+Method: (\w+)/g)].length;
      expect(encontradas).toBe(esperadas.length);
    });
  }

  it('toda ruta está publicada en alguna función', () => {
    const total = [...plantilla.matchAll(/Path: \/api\/v1/g)].length;
    expect(total).toBe(RUTAS.length);
  });

  it('las Lambdas internas no tienen eventos HTTP', () => {
    expect(bloque('CapturaFn')).not.toContain('HttpApi');
    expect(bloque('RecuperacionFn')).not.toContain('HttpApi');
  });

  it('la tabla de Solicitudes emite Streams con imágenes anterior y nueva', () => {
    expect(bloque('TablaSolicitudes')).toContain('NEW_AND_OLD_IMAGES');
  });

  it('la bóveda tiene Object Lock en modo GOVERNANCE y versionado', () => {
    const b = bloque('BucketBoveda');
    expect(b).toContain('Mode: GOVERNANCE');
    expect(b).toContain('Status: Enabled');
  });

  it('no incluye credenciales ni recursos fuera de alcance', () => {
    expect(plantilla).not.toMatch(/AKIA[0-9A-Z]{16}/);
    for (const t of ['AWS::EC2::', 'AWS::SNS::', 'AWS::Scheduler', 'AWS::Events::Rule', 'AWS::SQS::']) expect(plantilla).not.toContain(t);
  });
});
