import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Bucket, Evidence, EvidenceRef } from '../ports';

/**
 * Evidencias locales: cada escritura crea una versión nueva y nunca modifica las anteriores,
 * pero NO equivale a S3 Object Lock: cualquiera con acceso al disco puede alterar los archivos.
 * Si `dir` no se indica, se mantiene en memoria (pruebas).
 */
export class LocalEvidence implements Evidence {
  readonly proteccion = 'LOCAL_SIMULADA' as const;
  private mem = new Map<string, string>();
  private ultima = new Map<string, string>();
  private n = 0;

  constructor(private dir?: string) {}

  private ruta(b: Bucket, key: string, v: string) {
    return join(this.dir!, b, key, `${v}.json`);
  }

  async putJson(bucket: Bucket, key: string, body: unknown): Promise<EvidenceRef> {
    const versionId = `v${Date.now().toString(36)}-${(++this.n).toString(36)}`;
    const texto = JSON.stringify(body);
    if (this.dir) {
      const r = this.ruta(bucket, key, versionId);
      mkdirSync(dirname(r), { recursive: true });
      writeFileSync(r, texto);
      writeFileSync(join(dirname(r), 'ULTIMA'), versionId);
    } else {
      this.mem.set(`${bucket}/${key}/${versionId}`, texto);
      this.ultima.set(`${bucket}/${key}`, versionId);
    }
    return { key, versionId };
  }

  async getJson<T>(bucket: Bucket, ref: { key: string; versionId?: string }): Promise<T | undefined> {
    let v = ref.versionId;
    if (this.dir) {
      if (!v) {
        const f = join(this.dir, bucket, ref.key, 'ULTIMA');
        if (!existsSync(f)) return undefined;
        v = readFileSync(f, 'utf8');
      }
      const r = this.ruta(bucket, ref.key, v);
      return existsSync(r) ? (JSON.parse(readFileSync(r, 'utf8')) as T) : undefined;
    }
    v = v ?? this.ultima.get(`${bucket}/${ref.key}`);
    const t = v && this.mem.get(`${bucket}/${ref.key}/${v}`);
    return t ? (JSON.parse(t) as T) : undefined;
  }
}
