import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { erNodes, parseDbSchema } from '../src/web/components/db/parse';

const PG = `
name: Main
engine: postgresql
tables:
  - name: teachers
    columns:
      - { name: id, type: uuid, pk: true }
      - { name: email, type: citext, unique: true, pii: "login id" }
  - name: exams
    columns:
      - { name: id, type: uuid, pk: true }
      - { name: teacher_id, type: uuid, ref: teachers.id, onDelete: cascade }
      - { name: reviewer_id, type: uuid, ref: teachers.id, nullable: true }
      - { name: price, type: "numeric(10,2)", default: 0 }
    indexes:
      - { name: exams_teacher_idx, columns: [teacher_id, price desc], for: "Teacher's list" }
accessPatterns:
  - { name: Teacher's exams, table: exams, index: exams_teacher_idx }
`;

const parse = (src: string) => {
  const r = parseDbSchema(src);
  if (!r.ok) throw new Error(`${r.error.code} at ${r.error.where}: ${r.error.detail ?? ''}`);
  return r.schema;
};
const errorOf = (src: string) => {
  const r = parseDbSchema(src);
  return r.ok ? 'ok' : `${r.error.code} ${r.error.where}`;
};

describe('parseDbSchema', () => {
  it('reads tables and turns foreign keys into relations', () => {
    const s = parse(PG);
    expect(s.engine).toBe('postgresql');
    const exams = s.tables[1];
    expect(exams.columns.map((c) => [c.name, c.nullable, c.ref ? `${c.ref.table}.${c.ref.column}` : ''])).toEqual([
      ['id', false, ''],
      ['teacher_id', false, 'teachers.id'],
      ['reviewer_id', true, 'teachers.id'],
      ['price', false, ''],
    ]);
    expect(exams.columns[1].onDelete).toBe('cascade');
    expect(s.tables[0].columns[1].pii).toBe('login id');
    expect(s.relations.map((r) => `${r.from}->${r.to} ${r.type}${r.optional ? ' optional' : ''} via ${r.via}`)).toEqual([
      'teachers->exams one-to-many via teacher_id',
      'teachers->exams one-to-many optional via reviewer_id',
    ]);
  });

  it('draws single-table entities instead of their table', () => {
    const s = parse(`
name: D
engine: dynamodb
tables:
  - name: t
    key: { pk: PK, sk: SK }
    columns: [{ name: PK, type: S }, { name: SK, type: S }, { name: G1, type: S }, { name: title, type: S }]
    indexes: [{ name: GSI1, pk: G1, projection: ALL }]
    entities:
      - { name: Exam, pk: "EXAM#<id>", sk: META, gsi1pk: "X#<id>", attributes: [title] }
      - { name: Question, pk: "EXAM#<id>", sk: "Q#<n>" }
relations: [{ from: Exam, to: Question, label: contains }]
`);
    expect(erNodes(s).map((n) => n.name)).toEqual(['Exam', 'Question']);
    expect(s.tables[0].entities[0].indexKeys).toEqual([{ name: 'gsi1pk', value: 'X#<id>' }]);
    expect(s.relations[0]).toMatchObject({ from: 'Exam', to: 'Question', type: 'one-to-many' });
  });

  it.each([
    ['name: x', 'required $.engine'],
    ['name: x\nengine: cobol', 'badValue $.engine'],
    ['name: x\nengine: mysql\ntables: [{ name: a, colums: [] }]', 'unknownField tables[0].colums'],
    ['name: x\nengine: mysql\ntables: [{ name: a, columns: [{ name: p, type: numeric(5,2) }] }]', 'unquotedComma tables[0].columns[0]'],
    ['name: x\nengine: mysql\ntables: [{ name: a, columns: [{ name: id, type: int }, { name: id, type: int }] }]', 'duplicate tables[0].columns[1]'],
    ['name: x\nengine: mysql\ntables: [{ name: a, columns: [{ name: b_id, type: int, ref: b.id }] }]', 'unknownRef tables[0].columns[0].ref'],
    ['name: x\nengine: mysql\ntables: [{ name: a, columns: [{ name: id, type: int }], indexes: [{ name: i, columns: [nope] }] }]', 'unknownRef tables[0].indexes[0].columns[0]'],
    ['name: x\nengine: mysql\ntables: [{ name: a, columns: [{ name: id, type: int }] }]\naccessPatterns: [{ name: q, table: a, index: missing }]', 'unknownRef accessPatterns[0].index'],
    ['name: x\nengine: redis\nkeys: [{ pattern: "a:<id>", type: blob }]', 'badValue keys[0].type'],
    ['[1, 2]', 'notObject '],
  ])('rejects %j', (src, expected) => {
    expect(errorOf(src)).toBe(expected);
  });

  it('accepts every example of the format documentation', () => {
    const doc = fs.readFileSync(path.resolve(__dirname, '../../../plugin/skills/db-design/schema-format.md'), 'utf8');
    const blocks = [...doc.matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(blocks.length).toBeGreaterThan(4);
    for (const block of blocks) {
      // Most examples show one part of a file: complete them with the required fields.
      let src = block;
      if (!/^engine:/m.test(src)) src = `engine: ${/^keys:/m.test(src) ? 'redis' : 'postgresql'}\n${src}`;
      if (!/^name:/m.test(src)) src = `name: Example\n${src}`;
      // Access patterns name the table of the first example.
      if (/^accessPatterns:/m.test(src) && !/^tables:/m.test(src)) src += blocks.find((x) => x.startsWith('tables:'))!;
      // Relations name entities defined in the DynamoDB example.
      if (/^relations:/m.test(src) && !/^tables:/m.test(src)) src += 'tables:\n  - name: t\n    entities: [{ name: Exam }, { name: Question }]\n';
      const r = parseDbSchema(src);
      expect(r.ok ? 'ok' : `${r.error.code} ${r.error.where} ${r.error.detail ?? ''}\n${block}`).toBe('ok');
    }
  });
});
