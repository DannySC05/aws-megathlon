import type { DynamoDBBatchResponse, DynamoDBStreamEvent, DynamoDBRecord } from 'aws-lambda';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { construirContexto } from '../context';
import type { Ctx, EventoCambio } from '../ports';
import { procesarEvento } from '../services/captura';

let ctx: Ctx | undefined;

/** Normaliza un registro de DynamoDB Streams (la lógica de negocio no depende de su formato). */
export function normalizar(r: DynamoDBRecord): EventoCambio {
  const d = r.dynamodb!;
  const kind = r.eventName === 'INSERT' ? 'INSERT' : r.eventName === 'REMOVE' ? 'REMOVE' : 'MODIFY';
  const antes = d.OldImage ? (unmarshall(d.OldImage as any) as any) : undefined;
  const despues = d.NewImage ? (unmarshall(d.NewImage as any) as any) : undefined;
  return {
    // Determinista entre reintentos: número de secuencia (orden) + eventID.
    eventId: `${(d.SequenceNumber ?? '0').padStart(40, '0')}-${(r.eventID ?? '').slice(0, 8)}`,
    kind,
    id: (despues ?? antes).pk,
    ts: new Date((d.ApproximateCreationDateTime ?? Date.now() / 1000) * 1000).toISOString(),
    antes,
    despues,
  };
}

/** Respuesta parcial de fallos: ante el primer error se reintenta ese registro y los siguientes (se conserva el orden). */
export const handler = async (event: DynamoDBStreamEvent): Promise<DynamoDBBatchResponse> => {
  ctx ??= construirContexto();
  const fallos: { itemIdentifier: string }[] = [];
  for (const r of event.Records) {
    if (fallos.length) {
      fallos.push({ itemIdentifier: r.dynamodb!.SequenceNumber! });
      continue;
    }
    try {
      await procesarEvento(ctx, normalizar(r));
    } catch (e) {
      console.error('Fallo de captura', r.eventID, e);
      fallos.push({ itemIdentifier: r.dynamodb!.SequenceNumber! });
    }
  }
  return { batchItemFailures: fallos };
};
