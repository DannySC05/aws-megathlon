import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { CondFailed, type Cond, type Db, type Item, type Table, type TableName, type TxOp } from '../ports';

export type NombresTablas = Record<TableName, string>;

/** Construye ConditionExpression con alias para soportar rutas anidadas (payload.estado_entrega). */
export function condicion(conds?: Cond[]) {
  if (!conds?.length) return {};
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const partes: string[] = [];
  conds.forEach((c, i) => {
    if (c.kind === 'absent') partes.push('attribute_not_exists(#pk)');
    else if (c.kind === 'present') partes.push('attribute_exists(#pk)');
    else {
      const ruta = c.field
        .split('.')
        .map((p, j) => {
          names[`#c${i}_${j}`] = p;
          return `#c${i}_${j}`;
        })
        .join('.');
      if (c.value === undefined) partes.push(`attribute_not_exists(${ruta})`);
      else {
        values[`:v${i}`] = c.value;
        partes.push(`${ruta} = :v${i}`);
      }
    }
  });
  // DynamoDB rechaza alias declarados y no usados: #pk solo si alguna condición lo referencia.
  if (partes.some((x) => x.includes('#pk'))) names['#pk'] = 'pk';
  return {
    ConditionExpression: partes.join(' AND '),
    ExpressionAttributeNames: names,
    ...(Object.keys(values).length ? { ExpressionAttributeValues: values } : {}),
  };
}

const esCondicion = (e: any) =>
  e?.name === 'ConditionalCheckFailedException' ||
  (e?.name === 'TransactionCanceledException' && (e.CancellationReasons ?? []).some((r: any) => r?.Code === 'ConditionalCheckFailed'));

export class DynamoDb implements Db {
  private doc: DynamoDBDocumentClient;
  constructor(private tablas: NombresTablas, client = new DynamoDBClient({}), ) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  table(t: TableName): Table {
    const TableName = this.tablas[t];
    const doc = this.doc;
    return {
      async get(pk, sk) {
        const r = await doc.send(new GetCommand({ TableName, Key: { pk, sk }, ConsistentRead: true }));
        return r.Item as Item | undefined;
      },
      async put(item, cond) {
        try {
          await doc.send(new PutCommand({ TableName, Item: item, ...condicion(cond) }));
        } catch (e) {
          if (esCondicion(e)) throw new CondFailed();
          throw e;
        }
      },
      async delete(pk, sk, cond) {
        try {
          await doc.send(new DeleteCommand({ TableName, Key: { pk, sk }, ...condicion(cond) }));
        } catch (e) {
          if (esCondicion(e)) throw new CondFailed();
          throw e;
        }
      },
      async query(pk, prefix) {
        const out: Item[] = [];
        let ExclusiveStartKey: Record<string, unknown> | undefined;
        do {
          const r: any = await doc.send(
            new QueryCommand({
              TableName,
              ConsistentRead: true,
              KeyConditionExpression: prefix ? '#p = :p AND begins_with(#s, :s)' : '#p = :p',
              ExpressionAttributeNames: prefix ? { '#p': 'pk', '#s': 'sk' } : { '#p': 'pk' },
              ExpressionAttributeValues: prefix ? { ':p': pk, ':s': prefix } : { ':p': pk },
              ExclusiveStartKey,
            }),
          );
          out.push(...(r.Items as Item[]));
          ExclusiveStartKey = r.LastEvaluatedKey;
        } while (ExclusiveStartKey);
        return out;
      },
      async scan() {
        const out: Item[] = [];
        let ExclusiveStartKey: Record<string, unknown> | undefined;
        do {
          const r: any = await doc.send(new ScanCommand({ TableName, ConsistentRead: true, ExclusiveStartKey }));
          out.push(...(r.Items as Item[]));
          ExclusiveStartKey = r.LastEvaluatedKey;
        } while (ExclusiveStartKey);
        return out;
      },
    };
  }

  async transact(ops: TxOp[]): Promise<void> {
    const TransactItems = ops.map((o) => {
      const TableName = this.tablas[o.t];
      const c = condicion(o.cond);
      if (o.op === 'put') return { Put: { TableName, Item: o.item!, ...c } };
      if (o.op === 'delete') return { Delete: { TableName, Key: o.key!, ...c } };
      return { ConditionCheck: { TableName, Key: o.key!, ...(c as any) } };
    });
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: TransactItems as any }));
    } catch (e) {
      if (esCondicion(e)) throw new CondFailed();
      throw e;
    }
  }
}
