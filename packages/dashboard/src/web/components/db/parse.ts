import { parse as parseYaml } from 'yaml';

/**
 * Parses and checks a database schema file (scrum/tech/db/<name>.yaml). The format is documented for the plugin in
 * plugin/skills/db-design/schema-format.md. Unknown fields are errors, so a typo in a design does not go unnoticed.
 */

export const ENGINES = ['postgresql', 'mysql', 'mariadb', 'sqlserver', 'oracle', 'sqlite', 'dynamodb', 'mongodb', 'redis', 'other'] as const;
export type Engine = (typeof ENGINES)[number];
export const RELATION_TYPES = ['one-to-one', 'one-to-many', 'many-to-many'] as const;
export type RelationType = (typeof RELATION_TYPES)[number];
export const REDIS_TYPES = ['string', 'hash', 'list', 'set', 'zset', 'stream', 'json'] as const;
const REF_ACTIONS = ['cascade', 'restrict', 'set null', 'set default', 'no action'];

export interface Column {
  name: string;
  type: string;
  pk: boolean;
  nullable: boolean;
  default?: string;
  unique: boolean;
  ref?: { table: string; column: string };
  onDelete?: string;
  onUpdate?: string;
  check?: string;
  /** true, or how the data is protected and kept. */
  pii?: true | string;
  description?: string;
}

export interface Index {
  name: string;
  columns: string[];
  unique: boolean;
  where?: string;
  type?: string;
  /** DynamoDB GSI / LSI keys. */
  pk?: string;
  sk?: string;
  projection?: string;
  for?: string;
}

export interface Entity {
  name: string;
  pk?: string;
  sk?: string;
  /** GSI keys of the item, e.g. { name: 'gsi1pk', value: 'EXAMINEE#<id>' }. */
  indexKeys: { name: string; value: string }[];
  attributes: string[];
  description?: string;
}

export interface Table {
  name: string;
  description?: string;
  columns: Column[];
  indexes: Index[];
  key?: { pk: string; sk?: string };
  ttl?: string;
  entities: Entity[];
}

export interface Relation {
  from: string;
  to: string;
  type: RelationType;
  label?: string;
  /** For relations made from foreign keys: the end at `from` may be absent (a nullable foreign key). */
  optional?: boolean;
  /** The foreign key column, for relations made from foreign keys. */
  via?: string;
}

export interface RedisKey {
  pattern: string;
  type: string;
  ttl?: string;
  purpose?: string;
  fields: string[];
  pii?: true | string;
}

export interface AccessPattern {
  name: string;
  table?: string;
  index?: string;
  condition?: string;
  frequency?: string;
}

export interface DbSchema {
  name: string;
  engine: Engine;
  description?: string;
  tables: Table[];
  /** The relations written in the file, followed by those made from foreign keys. */
  relations: Relation[];
  keys: RedisKey[];
  accessPatterns: AccessPattern[];
}

export type SchemaErrorCode = 'yaml' | 'notObject' | 'required' | 'unknownField' | 'unquotedComma' | 'badValue' | 'duplicate' | 'unknownRef';
export type SchemaError = { code: SchemaErrorCode; where: string; detail?: string };
export type SchemaResult = { ok: true; schema: DbSchema } | { ok: false; error: SchemaError };

class Fail extends Error {
  constructor(readonly error: SchemaError) {
    super(error.code);
  }
}
const fail = (code: SchemaErrorCode, where: string, detail?: string): never => {
  throw new Fail({ code, where, detail });
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function obj(v: unknown, where: string, allowed: string[]): Obj {
  if (!isObj(v)) fail('badValue', where, 'expected a mapping');
  const o = v as Obj;
  for (const k of Object.keys(o)) {
    if (allowed.includes(k) || (allowed.includes('*pk/sk') && /^[a-z0-9_]+(pk|sk)$/.test(k))) continue;
    // `{ type: numeric(5,2) }` reads as type "numeric(5" plus an empty field "2)": the value needed quotes.
    if (o[k] === null) fail('unquotedComma', where, k);
    fail('unknownField', `${where}.${k}`);
  }
  return o;
}
function text(o: Obj, key: string, where: string, required: true): string;
function text(o: Obj, key: string, where: string, required?: false): string | undefined;
function text(o: Obj, key: string, where: string, required = false) {
  const v = o[key];
  if (v == null || v === '') {
    if (required) fail('required', `${where}.${key}`);
    return undefined;
  }
  if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') fail('badValue', `${where}.${key}`, 'expected text');
  return String(v).trim();
}
function flag(o: Obj, key: string, where: string) {
  const v = o[key];
  if (v == null) return false;
  if (typeof v !== 'boolean') fail('badValue', `${where}.${key}`, 'expected true or false');
  return v as boolean;
}
function list(o: Obj, key: string, where: string): unknown[] {
  const v = o[key];
  if (v == null) return [];
  if (!Array.isArray(v)) fail('badValue', `${where}.${key}`, 'expected a list');
  return v as unknown[];
}
function texts(o: Obj, key: string, where: string) {
  return list(o, key, where).map((x, i) => {
    if (typeof x !== 'string' && typeof x !== 'number') fail('badValue', `${where}.${key}[${i}]`, 'expected text');
    return String(x).trim();
  });
}
function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], where: string): T | undefined {
  if (value === undefined) return undefined;
  if (!allowed.includes(value as T)) fail('badValue', where, `one of ${allowed.join(', ')}`);
  return value as T;
}
function pii(o: Obj, where: string): true | string | undefined {
  const v = o.pii;
  if (v == null || v === false) return undefined;
  if (v === true) return true;
  if (typeof v === 'string' && v.trim()) return v.trim();
  return fail('badValue', `${where}.pii`, 'expected true or a description');
}
function unique<T>(items: T[], name: (t: T) => string, where: string) {
  const seen = new Set<string>();
  items.forEach((it, i) => {
    const n = name(it);
    if (seen.has(n)) fail('duplicate', `${where}[${i}]`, n);
    seen.add(n);
  });
}
/** "created_at desc" names the column created_at. */
const columnOf = (spec: string) => spec.replace(/\s+(asc|desc)$/i, '').trim();

export function parseDbSchema(source: string): SchemaResult {
  try {
    return { ok: true, schema: build(source) };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: e.error };
    throw e;
  }
}

function build(source: string): DbSchema {
  let doc: unknown;
  try {
    doc = parseYaml(source);
  } catch (e) {
    fail('yaml', '', e instanceof Error ? e.message.split('\n')[0] : String(e));
  }
  if (!isObj(doc)) fail('notObject', '');
  const root = obj(doc, '$', ['name', 'engine', 'description', 'tables', 'relations', 'keys', 'accessPatterns']);
  const name = text(root, 'name', '$', true);
  const engine = oneOf(text(root, 'engine', '$', true), ENGINES, '$.engine')!;

  const tables: Table[] = list(root, 'tables', '$').map((raw, ti) => {
    const w = `tables[${ti}]`;
    const t = obj(raw, w, ['name', 'description', 'columns', 'indexes', 'key', 'ttl', 'entities']);
    const columns: Column[] = list(t, 'columns', w).map((rc, ci) => {
      const cw = `${w}.columns[${ci}]`;
      const c = obj(rc, cw, ['name', 'type', 'pk', 'nullable', 'default', 'unique', 'ref', 'onDelete', 'onUpdate', 'check', 'pii', 'description']);
      const ref = text(c, 'ref', cw);
      let parsedRef: Column['ref'];
      if (ref !== undefined) {
        const m = /^([^.\s]+)\.([^.\s]+)$/.exec(ref);
        if (!m) fail('badValue', `${cw}.ref`, 'expected <table>.<column>');
        parsedRef = { table: m![1], column: m![2] };
      }
      return {
        name: text(c, 'name', cw, true),
        type: text(c, 'type', cw, true),
        pk: flag(c, 'pk', cw),
        nullable: flag(c, 'nullable', cw),
        default: text(c, 'default', cw),
        unique: flag(c, 'unique', cw),
        ref: parsedRef,
        onDelete: oneOf(text(c, 'onDelete', cw)?.toLowerCase(), REF_ACTIONS, `${cw}.onDelete`),
        onUpdate: oneOf(text(c, 'onUpdate', cw)?.toLowerCase(), REF_ACTIONS, `${cw}.onUpdate`),
        check: text(c, 'check', cw),
        pii: pii(c, cw),
        description: text(c, 'description', cw),
      };
    });
    unique(columns, (c) => c.name, `${w}.columns`);
    const colNames = new Set(columns.map((c) => c.name));
    const needColumn = (col: string | undefined, where: string) => {
      if (col !== undefined && colNames.size && !colNames.has(col)) fail('unknownRef', where, col);
    };

    const indexes: Index[] = list(t, 'indexes', w).map((ri, ii) => {
      const iw = `${w}.indexes[${ii}]`;
      const ix = obj(ri, iw, ['name', 'columns', 'unique', 'where', 'type', 'pk', 'sk', 'projection', 'for']);
      const out: Index = {
        name: text(ix, 'name', iw, true),
        columns: texts(ix, 'columns', iw),
        unique: flag(ix, 'unique', iw),
        where: text(ix, 'where', iw),
        type: text(ix, 'type', iw),
        pk: text(ix, 'pk', iw),
        sk: text(ix, 'sk', iw),
        projection: text(ix, 'projection', iw),
        for: text(ix, 'for', iw),
      };
      if (!out.columns.length && !out.pk) fail('required', `${iw}.columns`);
      out.columns.forEach((c, k) => needColumn(columnOf(c), `${iw}.columns[${k}]`));
      needColumn(out.pk, `${iw}.pk`);
      needColumn(out.sk, `${iw}.sk`);
      return out;
    });
    unique(indexes, (x) => x.name, `${w}.indexes`);

    let key: Table['key'];
    if (t.key != null) {
      const k = obj(t.key, `${w}.key`, ['pk', 'sk']);
      key = { pk: text(k, 'pk', `${w}.key`, true), sk: text(k, 'sk', `${w}.key`) };
      needColumn(key.pk, `${w}.key.pk`);
      needColumn(key.sk, `${w}.key.sk`);
    }
    const ttl = text(t, 'ttl', w);
    needColumn(ttl, `${w}.ttl`);

    const entities: Entity[] = list(t, 'entities', w).map((re, ei) => {
      const ew = `${w}.entities[${ei}]`;
      const e = obj(re, ew, ['name', 'pk', 'sk', 'attributes', 'description', '*pk/sk']);
      const attributes = texts(e, 'attributes', ew);
      attributes.forEach((a, k) => needColumn(a, `${ew}.attributes[${k}]`));
      return {
        name: text(e, 'name', ew, true),
        pk: text(e, 'pk', ew),
        sk: text(e, 'sk', ew),
        indexKeys: Object.keys(e)
          .filter((k) => k !== 'pk' && k !== 'sk' && /^[a-z0-9_]+(pk|sk)$/.test(k))
          .map((k) => ({ name: k, value: text(e, k, ew, true) })),
        attributes,
        description: text(e, 'description', ew),
      };
    });

    return { name: text(t, 'name', w, true), description: text(t, 'description', w), columns, indexes, key, ttl, entities };
  });
  unique(tables, (t) => t.name, 'tables');
  const entityNames = tables.flatMap((t) => t.entities.map((e) => e.name));
  unique(entityNames.map((n) => ({ n })), (x) => x.n, 'entities');

  // Foreign keys must point at a column that exists.
  const byName = new Map(tables.map((t) => [t.name, t]));
  const derived: Relation[] = [];
  tables.forEach((t, ti) =>
    t.columns.forEach((c, ci) => {
      if (!c.ref) return;
      const target = byName.get(c.ref.table);
      if (!target || (target.columns.length && !target.columns.some((x) => x.name === c.ref!.column))) fail('unknownRef', `tables[${ti}].columns[${ci}].ref`, `${c.ref.table}.${c.ref.column}`);
      const oneToOne = c.unique || (t.columns.filter((x) => x.pk).length === 1 && c.pk);
      derived.push({ from: c.ref.table, to: t.name, type: oneToOne ? 'one-to-one' : 'one-to-many', optional: c.nullable, via: c.name });
    }),
  );

  const nodeNames = new Set([...tables.map((t) => t.name), ...entityNames]);
  const relations: Relation[] = list(root, 'relations', '$').map((rr, ri) => {
    const w = `relations[${ri}]`;
    const r = obj(rr, w, ['from', 'to', 'type', 'label']);
    const from = text(r, 'from', w, true);
    const to = text(r, 'to', w, true);
    if (!nodeNames.has(from)) fail('unknownRef', `${w}.from`, from);
    if (!nodeNames.has(to)) fail('unknownRef', `${w}.to`, to);
    return { from, to, type: oneOf(text(r, 'type', w) ?? 'one-to-many', RELATION_TYPES, `${w}.type`)!, label: text(r, 'label', w) };
  });

  const keys: RedisKey[] = list(root, 'keys', '$').map((rk, ki) => {
    const w = `keys[${ki}]`;
    const k = obj(rk, w, ['pattern', 'type', 'ttl', 'purpose', 'fields', 'pii']);
    return {
      pattern: text(k, 'pattern', w, true),
      type: oneOf(text(k, 'type', w, true), REDIS_TYPES, `${w}.type`)!,
      ttl: text(k, 'ttl', w),
      purpose: text(k, 'purpose', w),
      fields: texts(k, 'fields', w),
      pii: pii(k, w),
    };
  });
  unique(keys, (k) => k.pattern, 'keys');

  const accessPatterns: AccessPattern[] = list(root, 'accessPatterns', '$').map((ra, ai) => {
    const w = `accessPatterns[${ai}]`;
    const a = obj(ra, w, ['name', 'table', 'index', 'condition', 'frequency']);
    const ap: AccessPattern = { name: text(a, 'name', w, true), table: text(a, 'table', w), index: text(a, 'index', w), condition: text(a, 'condition', w), frequency: text(a, 'frequency', w) };
    if (ap.table !== undefined && !byName.has(ap.table) && !keys.some((k) => k.pattern === ap.table)) fail('unknownRef', `${w}.table`, ap.table);
    const t = ap.table ? byName.get(ap.table) : undefined;
    if (t && ap.index !== undefined && !t.indexes.some((x) => x.name === ap.index)) fail('unknownRef', `${w}.index`, ap.index);
    return ap;
  });

  return { name, engine, description: text(root, 'description', '$'), tables, relations: [...relations, ...derived], keys, accessPatterns };
}

/** The boxes of the ER diagram: every table, except that a table with entities is drawn as its entities. */
export function erNodes(s: DbSchema): { name: string; table: Table; entity?: Entity }[] {
  return s.tables.flatMap((t) => (t.entities.length ? t.entities.map((e) => ({ name: e.name, table: t, entity: e })) : [{ name: t.name, table: t }]));
}
