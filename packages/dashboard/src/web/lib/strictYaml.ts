import { parse as parseYaml } from 'yaml';

/**
 * Helpers for reading the YAML files the plugin writes in a fixed format (DB schemas, the CI/CD design). Unknown fields
 * are errors, so a typo does not go unnoticed. A check fails by throwing; `readStrict` turns that into a result.
 */

export type SchemaErrorCode = 'yaml' | 'notObject' | 'required' | 'unknownField' | 'unquotedComma' | 'badValue' | 'duplicate' | 'unknownRef' | 'cycle';
export type SchemaError = { code: SchemaErrorCode; where: string; detail?: string };
export type StrictResult<T> = { ok: true; value: T } | { ok: false; error: SchemaError };

class Fail extends Error {
  constructor(readonly error: SchemaError) {
    super(error.code);
  }
}
export const fail = (code: SchemaErrorCode, where: string, detail?: string): never => {
  throw new Fail({ code, where, detail });
};

/** Parses `source` and hands the document to `build`; a failed check becomes `{ ok: false }`. */
export function readStrict<T>(source: string, build: (doc: Obj) => T): StrictResult<T> {
  try {
    let doc: unknown;
    try {
      doc = parseYaml(source);
    } catch (e) {
      fail('yaml', '', e instanceof Error ? e.message.split('\n')[0] : String(e));
    }
    if (!isObj(doc)) fail('notObject', '');
    return { ok: true, value: build(doc as Obj) };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: e.error };
    throw e;
  }
}

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A mapping with only the `allowed` fields (and those `extra` accepts). */
export function obj(v: unknown, where: string, allowed: string[], extra?: (key: string) => boolean): Obj {
  if (!isObj(v)) fail('badValue', where, 'expected a mapping');
  const o = v as Obj;
  for (const k of Object.keys(o)) {
    if (allowed.includes(k) || extra?.(k)) continue;
    // `{ type: numeric(5,2) }` reads as type "numeric(5" plus an empty field "2)": the value needed quotes.
    if (o[k] === null) fail('unquotedComma', where, k);
    fail('unknownField', `${where}.${k}`);
  }
  return o;
}

export function text(o: Obj, key: string, where: string, required: true): string;
export function text(o: Obj, key: string, where: string, required?: false): string | undefined;
export function text(o: Obj, key: string, where: string, required = false) {
  const v = o[key];
  if (v == null || v === '') {
    if (required) fail('required', `${where}.${key}`);
    return undefined;
  }
  if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') fail('badValue', `${where}.${key}`, 'expected text');
  return String(v).trim();
}

export function flag(o: Obj, key: string, where: string) {
  const v = o[key];
  if (v == null) return false;
  if (typeof v !== 'boolean') fail('badValue', `${where}.${key}`, 'expected true or false');
  return v as boolean;
}

export function list(o: Obj, key: string, where: string): unknown[] {
  const v = o[key];
  if (v == null) return [];
  if (!Array.isArray(v)) fail('badValue', `${where}.${key}`, 'expected a list');
  return v as unknown[];
}

/** A list of texts. A single text is read as a list of one. */
export function texts(o: Obj, key: string, where: string) {
  const v = o[key];
  if (typeof v === 'string' && v.trim()) return [v.trim()];
  return list(o, key, where).map((x, i) => {
    if (typeof x !== 'string' && typeof x !== 'number') fail('badValue', `${where}.${key}[${i}]`, 'expected text');
    return String(x).trim();
  });
}

export function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], where: string): T | undefined {
  if (value === undefined) return undefined;
  if (!allowed.includes(value as T)) fail('badValue', where, `one of ${allowed.join(', ')}`);
  return value as T;
}

export function unique<T>(items: T[], name: (t: T) => string, where: string) {
  const seen = new Set<string>();
  items.forEach((it, i) => {
    const n = name(it);
    if (seen.has(n)) fail('duplicate', `${where}[${i}]`, n);
    seen.add(n);
  });
}
