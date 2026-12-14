import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CondFailed, TABLAS, type Cond, type Db, type Item, type Table, type TableName, type TxOp } from '../ports';

type Listener = (t: TableName, kind: 'INSERT' | 'MODIFY' | 'REMOVE', antes?: Item, despues?: Item) => void;

const clon = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
const k = (pk: string, sk: string) => `${pk}\u0000${sk}`;
const leer = (o: any, path: string) => path.split('.').reduce((a, p) => (a == null ? undefined : a[p]), o);

function cumple(actual: Item | undefined, conds?: Cond[]): boolean {
  for (const c of conds ?? []) {
    if (c.kind === 'absent' && actual) return false;
    if (c.kind === 'present' && !actual) return false;
    if (c.kind === 'eq') {
      if (!actual) return false;
      const v = leer(actual, c.field);
      if (c.value === undefined ? v !== undefined : JSON.stringify(v) !== JSON.stringify(c.value)) return false;
    }
  }
  return true;
}

/** Base de datos en memoria con persistencia opcional en un archivo JSON (entorno LOCAL). */
export class MemoryDb implements Db {
  private data: Record<TableName, Map<string, Item>> = Object.fromEntries(TABLAS.map((t) => [t, new Map()])) as any;
  private listeners: Listener[] = [];
  private guardando = false;

  constructor(private archivo?: string) {
    if (archivo && existsSync(archivo)) {
      const raw = JSON.parse(readFileSync(archivo, 'utf8')) as Record<string, Item[]>;
      for (const t of TABLAS) for (const it of raw[t] ?? []) this.data[t].set(k(it.pk, it.sk), it);
    }
  }

  onChange(l: Listener) {
    this.listeners.push(l);
  }

  private persistir() {
    if (!this.archivo || this.guardando) return;
    this.guardando = true;
    queueMicrotask(() => {
      this.guardando = false;
      mkdirSync(dirname(this.archivo!), { recursive: true });
      const out: Record<string, Item[]> = {};
      for (const t of TABLAS) out[t] = [...this.data[t].values()];
      writeFileSync(this.archivo!, JSON.stringify(out));
    });
  }

  private aplicar(t: TableName, op: 'put' | 'delete', item?: Item, key?: { pk: string; sk: string }) {
    const clave = op === 'put' ? k(item!.pk, item!.sk) : k(key!.pk, key!.sk);
    const antes = this.data[t].get(clave);
    if (op === 'put') this.data[t].set(clave, clon(item!));
    else this.data[t].delete(clave);
    const despues = op === 'put' ? this.data[t].get(clave) : undefined;
    const kind = op === 'delete' ? 'REMOVE' : antes ? 'MODIFY' : 'INSERT';
    if (op === 'delete' && !antes) return;
    for (const l of this.listeners) l(t, kind, clon(antes), clon(despues));
  }

  table(t: TableName): Table {
    const self = this;
    return {
      async get(pk, sk) {
        return clon(self.data[t].get(k(pk, sk)));
      },
      async put(item, cond) {
        if (!cumple(self.data[t].get(k(item.pk, item.sk)), cond)) throw new CondFailed();
        self.aplicar(t, 'put', item);
        self.persistir();
      },
      async delete(pk, sk, cond) {
        if (!cumple(self.data[t].get(k(pk, sk)), cond)) throw new CondFailed();
        self.aplicar(t, 'delete', undefined, { pk, sk });
        self.persistir();
      },
      async query(pk, prefix) {
        return [...self.data[t].values()]
          .filter((i) => i.pk === pk && (!prefix || i.sk.startsWith(prefix)))
          .sort((a, b) => (a.sk < b.sk ? -1 : 1))
          .map(clon);
      },
      async scan() {
        return [...self.data[t].values()].map(clon);
      },
    };
  }

  async transact(ops: TxOp[]): Promise<void> {
    for (const o of ops) {
      const key = o.key ?? { pk: o.item!.pk, sk: o.item!.sk };
      if (!cumple(this.data[o.t].get(k(key.pk, key.sk)), o.cond)) throw new CondFailed();
    }
    for (const o of ops) if (o.op !== 'check') this.aplicar(o.t, o.op, o.item, o.key);
    this.persistir();
  }
}
