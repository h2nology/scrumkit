// A minimal JSON Schema validator (zero dependencies).
// Supports only the keywords the plugin's schemas use:
// type / enum / required / properties / additionalProperties / items / minimum / maximum / pattern
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let schemaDir = process.env.SCRUM_SCHEMA_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'schemas');
const cache = new Map();

/** Once the dashboard bundles this code the schema files live elsewhere, so the directory can be set from outside. */
export function setSchemaDir(dir) {
  schemaDir = dir;
  cache.clear();
}

export function loadSchema(name) {
  if (!cache.has(name)) {
    const file = path.join(schemaDir, `${name}.schema.json`);
    cache.set(name, JSON.parse(fs.readFileSync(file, 'utf8')));
  }
  return cache.get(name);
}

function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

function matchesType(v, t) {
  const actual = typeOf(v);
  if (t === 'number') return actual === 'number' || actual === 'integer';
  return actual === t;
}

function check(schema, value, where, errors) {
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(value, t))) {
      errors.push(`${where}: expected type ${types.join('|')}, got ${typeOf(value)}`);
      return;
    }
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${where}: value ${JSON.stringify(value)} is not one of the allowed values (${schema.enum.map((e) => JSON.stringify(e)).join(', ')})`);
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) {
    errors.push(`${where}: must not be less than ${schema.minimum}`);
  }
  if (typeof value === 'number' && schema.maximum !== undefined && value > schema.maximum) {
    errors.push(`${where}: must not be more than ${schema.maximum}`);
  }
  if (typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) {
    errors.push(`${where}: does not match the pattern ${schema.pattern}`);
  }
  if (typeOf(value) === 'object') {
    for (const key of schema.required ?? []) {
      if (value[key] === undefined) errors.push(`${where}: missing required property ${key}`);
    }
    for (const [key, sub] of Object.entries(schema.properties ?? {})) {
      if (value[key] !== undefined) check(sub, value[key], `${where}.${key}`, errors);
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!(schema.properties && key in schema.properties)) errors.push(`${where}: property not allowed: ${key}`);
      }
    }
  }
  if (Array.isArray(value) && schema.items) {
    value.forEach((item, i) => check(schema.items, item, `${where}[${i}]`, errors));
  }
}

/** Returns an array of error messages; an empty array means valid. */
export function validate(schemaName, value) {
  const errors = [];
  check(loadSchema(schemaName), value, '$', errors);
  return errors;
}
