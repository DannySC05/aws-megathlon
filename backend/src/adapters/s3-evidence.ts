import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Bucket, Evidence, EvidenceRef } from '../ports';

/** Evidencias en S3: la bóveda tiene versionado y Object Lock Governance (definidos en la plantilla SAM). */
export class S3Evidence implements Evidence {
  readonly proteccion = 'S3_OBJECT_LOCK' as const;
  constructor(
    private buckets: Record<Bucket, string>,
    private s3 = new S3Client({}),
  ) {}

  async putJson(bucket: Bucket, key: string, body: unknown): Promise<EvidenceRef> {
    const r = await this.s3.send(
      new PutObjectCommand({ Bucket: this.buckets[bucket], Key: key, Body: JSON.stringify(body), ContentType: 'application/json' }),
    );
    if (!r.VersionId) throw new Error(`El bucket ${this.buckets[bucket]} no devolvió VersionId: ¿versionado activo?`);
    return { key, versionId: r.VersionId };
  }

  async getJson<T>(bucket: Bucket, ref: { key: string; versionId?: string }): Promise<T | undefined> {
    try {
      const r = await this.s3.send(new GetObjectCommand({ Bucket: this.buckets[bucket], Key: ref.key, VersionId: ref.versionId }));
      return JSON.parse(await r.Body!.transformToString()) as T;
    } catch (e: any) {
      if (e?.name === 'NoSuchKey' || e?.name === 'NoSuchVersion') return undefined;
      throw e;
    }
  }
}
