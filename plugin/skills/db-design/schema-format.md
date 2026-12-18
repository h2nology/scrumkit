# The database schema file (`scrum/tech/db/<name>.yaml`)

Each database is described by one YAML file. The dashboard reads it and shows an ER diagram, a browsable list of tables with their columns, keys and indexes, the access patterns, and the personal information. Put the reasoning (why this design, what changed, migration and rollback) in `scrum/tech/db/<name>.md` next to it: the dashboard shows that file as the database's notes.

Only the fields below are read; anything else is reported by the dashboard as an error, so a typo does not go unnoticed.

In the one-line `{ key: value, ... }` form, a value that contains a comma, a colon followed by a space, `#`, `{`, `}`, `[` or `]` must be quoted, and this includes types such as `numeric(10,2)`: `{ name: price, type: "numeric(10,2)", description: "Tax included, in yen" }`. Without the quotes the comma ends the value and the rest is read as another field.

## Top level

```yaml
name: Main database            # display name (required)
engine: postgresql             # postgresql | mysql | mariadb | sqlserver | oracle | sqlite | dynamodb | mongodb | redis | other (required)
description: Exams, questions and submissions of the online exam system.
tables: []                     # tables (RDB), collections (MongoDB) or tables (DynamoDB)
relations: []                  # relations that are not foreign keys (NoSQL, single-table entities)
keys: []                       # Redis keys
accessPatterns: []             # how the data is read and written
```

## Tables (RDB, MongoDB)

```yaml
tables:
  - name: teachers
    columns:
      - { name: id, type: uuid, pk: true }
      - { name: email, type: citext, unique: true, pii: "login id; deleted 30 days after the account is closed" }
  - name: exams
    description: An exam created by a teacher.
    columns:
      - { name: id, type: uuid, pk: true, description: "UUID v7, so that ids sort by creation time" }
      - { name: teacher_id, type: uuid, ref: teachers.id, onDelete: cascade }
      - { name: title, type: varchar(200) }
      - { name: minutes, type: integer, check: minutes between 1 and 600 }
      - { name: published_at, type: timestamptz, nullable: true }
      - { name: created_at, type: timestamptz, default: now() }
    indexes:
      - { name: exams_teacher_created_idx, columns: [teacher_id, created_at desc], for: "Teacher's exam list, newest first" }
      - { name: exams_title_uq, columns: [teacher_id, title], unique: true, where: published_at is not null }
```

Column fields:

| Field | Meaning |
| --- | --- |
| `name`, `type` | required; `type` is written in the engine's own terms (`timestamptz`, `numeric(10,2)`, `ObjectId`...) |
| `pk: true` | part of the primary key (several columns make a composite key) |
| `nullable: true` | the column may be NULL. Columns are NOT NULL unless they say so |
| `default` | default value or expression |
| `unique: true` | a single-column unique constraint (use an index with `unique: true` for several columns) |
| `ref: <table>.<column>` | a foreign key; draws the relation in the ER diagram. `onDelete` / `onUpdate`: `cascade`, `restrict`, `set null`, `no action` |
| `check` | a CHECK constraint, as an expression |
| `pii` | personal or confidential data: `true`, or how it is protected and kept (`"bcrypt hash only"`, `"encrypted with KMS, deleted 1 year after withdrawal"`) |
| `description` | what the column means, and anything a reviewer must know |

Index fields: `name`, `columns` (a list; add ` desc` to a column for descending order), `unique: true`, `where` (a partial index), `type` (`btree`, `gin`, `hash`...), and `for`: the query this index serves. Every index needs a `for`.

For MongoDB, a collection is a table and its fields are columns; write embedded documents as a column of type `object` or `array<object>` and describe them, and put references between collections in `relations`.

## DynamoDB

```yaml
engine: dynamodb
tables:
  - name: exam
    description: Single-table design for exams, questions and submissions.
    key: { pk: PK, sk: SK }
    ttl: expiresAt                       # optional: the TTL attribute
    columns:                             # every attribute named by the key, the indexes, the TTL or an entity
      - { name: PK, type: S }
      - { name: SK, type: S }
      - { name: GSI1PK, type: S }
      - { name: GSI1SK, type: S }
      - { name: title, type: S }
      - { name: email, type: S, pii: "only on Submission items; deleted with the exam" }
      - { name: score, type: N }
      - { name: text, type: S }
      - { name: choices, type: L }
      - { name: minutes, type: N }
      - { name: expiresAt, type: N, description: "Epoch seconds" }
    indexes:                             # GSIs and LSIs
      - { name: GSI1, pk: GSI1PK, sk: GSI1SK, projection: ALL, for: Submissions of an examinee }
    entities:                            # single-table design: the item types stored in the table
      - { name: Exam, pk: "EXAM#<examId>", sk: META, attributes: [title, minutes] }
      - { name: Question, pk: "EXAM#<examId>", sk: "Q#<order>", attributes: [text, choices] }
      - { name: Submission, pk: "EXAM#<examId>", sk: "SUB#<examineeId>", gsi1pk: "EXAMINEE#<examineeId>", gsi1sk: "<submittedAt>", attributes: [email, score] }
relations:
  - { from: Exam, to: Question, type: one-to-many, label: contains }
  - { from: Exam, to: Submission, type: one-to-many, label: receives }
```

Entity fields: `name`, `pk`, `sk`, and the GSI keys written as `<index name, lower case>pk` / `<index name, lower case>sk` (here `gsi1pk`, `gsi1sk`); `attributes` lists the columns the item carries; `description`.

In the ER diagram a table with `entities` is drawn as its entities, and `relations` connect entities (or tables) by name.

## Relations

```yaml
relations:
  - { from: Exam, to: Question, type: one-to-many, label: contains }
```

`type`: `one-to-one`, `one-to-many` or `many-to-many`; `from` and `to` name a table or an entity. Do not repeat a relation that a `ref` already expresses.

## Redis

```yaml
engine: redis
keys:
  - pattern: "exam:session:<sessionId>"
    type: hash                           # string | hash | list | set | zset | stream | json
    ttl: 3h                              # or "none: <why it needs no TTL>"
    purpose: Answers in progress, so that a reload does not lose them
    fields: [answers, updatedAt]         # for hash, json, stream
    pii: true
```

## Access patterns

```yaml
accessPatterns:
  - name: Teacher's exam list
    table: exams                         # or a Redis key pattern
    index: exams_teacher_created_idx     # the index used; leave out when the primary key is used
    condition: teacher_id = :teacher order by created_at desc limit 20
    frequency: ~50/min at peak
```

For DynamoDB every access pattern must name its key condition, and none may need a Scan.
