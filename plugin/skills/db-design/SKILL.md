---
name: db-design
description: Database design. Covers mainstream RDBs (PostgreSQL, MySQL, SQL Server, Oracle, etc.) and mainstream NoSQL such as DynamoDB, MongoDB, and Redis. Use when implementing a Story requires adding or changing tables, collections, indexes, or cache keys.
user-invocable: false
---

# DB design

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as the database-related ADRs, `scrum/product/nfr.md` (data volume, performance, personal information, backups), the existing designs in `scrum/tech/db/`, and the Story being implemented and its Gherkin.

Design only what this Story needs, but stay consistent with the existing design. Do not create tables in advance for future Stories.

## Common

- **Start from the usage scenarios**: first list what this Story reads, what it writes, by what conditions it queries, roughly how much data there is, and how frequent it is; then design.
- **Naming**: one convention for the whole project (e.g. plural snake_case table names). Follow the existing conventions.
- **Personal information and confidential data**: mark which columns are personal information, and decide according to the NFR whether to encrypt, mask, or restrict access, as well as the retention period and the deletion method. Store only hashes of passwords.
- **Changes must be migratable and reversible**: make all changes through migration scripts (with the migration tool chosen during technology selection); do not change the database by hand.

## RDB

- **Table design**: design in third normal form first; denormalize only when there is a clear performance reason, and state the reason.
- **Primary keys**: every table has a primary key. Explain the chosen type and the reason (auto-increment, UUID v7, business key).
- **Leave constraints to the database**: `NOT NULL`, unique constraints, foreign keys, `CHECK`. Invariants the database can guarantee must not be left to the application alone.
- **Types**: fixed-point numbers for money, not floating point; time-zone-aware types for time, stored uniformly in UTC; for things like statuses, a database enum or a string with a `CHECK`; string lengths set according to actual need.
- **Indexes**: design them from the actual queries (the columns used in query conditions, sorting, and joins). For each index, state which query it is for. Foreign key columns usually need an index. Do not create indexes that will not be used.
- **Common columns**: created-at and updated-at times; when needed, also created-by, updated-by, and a version number for optimistic locking. Use soft deletion only when there is a clear requirement (it complicates both unique constraints and queries).
- **Transactions and concurrency**: which operations must be in one transaction; whether there are concurrent update problems, and whether to use optimistic or pessimistic locking (e.g. the same examinee submitting twice).
- **Migration safety**: when changing a table that already has data, consider lock time and zero-downtime release (when the NFR requires it). Add columns as nullable or with a default first; split renames and column drops across several releases (add the new one first, dual-write, migrate the data, then drop the old one); build indexes on large tables in a non-locking way.
- **Product differences**: use the features and conventions of the chosen product (e.g. PostgreSQL's `timestamptz`, `jsonb`, partial indexes; for MySQL, the `utf8mb4` character set and watching out for implicit commits).

## DynamoDB

With DynamoDB, **the access patterns come first and the table design second**; the order cannot be reversed.

1. List all access patterns (what is fetched by what, sorting, ranges, frequency).
2. Design the primary key: the partition key must spread data and access out and avoid hot spots; the sort key expresses hierarchy and range queries.
3. Whether to use single-table design: consider it when entities are often read together; otherwise one table per entity is easier to understand. State the reason for the choice.
4. GSI / LSI: each one corresponds to one specific access pattern. Note that GSIs are eventually consistent and cost extra.
5. List everything in a table of "access pattern → which table or index → key condition", and confirm that **no access pattern needs a Scan**.
6. Other: a single item must not exceed 400KB; use of transactions and conditional writes; TTL; capacity mode (on-demand or provisioned); when searching by arbitrary conditions or aggregation is needed, DynamoDB is not suitable and another means must be considered.

## Document databases (MongoDB, etc.)

- Embed or reference: embed what is read together, updated together, and bounded in number; reference what grows without bound or is referenced from several places.
- Design indexes from the queries (order of a compound index: equality, sort, range).
- Use schema validation to guarantee document structure; when several documents must be updated together, confirm whether a transaction is needed.

## Redis

- **The purpose must be explicit**: cache, session, rate limiting, leaderboard, distributed lock, queue. Unless persistence is enabled and has been evaluated, do not treat Redis as the only place the data is stored.
- **Key naming**: a uniform rule such as `<app>:<entity>:<id>:<field>`, written into the design.
- **Every key must have a TTL**, or the reason for not setting one must be stated. Describe the eviction policy for when memory is full.
- **Data structures**: choose by purpose (String, Hash, Set, Sorted Set, Stream...). Avoid very large keys; do not use `KEYS`.
- **Caching strategy**: when to write and when to invalidate; how to prevent cache stampede and cache avalanche (e.g. add a random value to the TTL); the application must be able to degrade gracefully when the cache is unavailable.
- **Consistency**: what happens when the database and the cache are inconsistent, and how long an inconsistency is acceptable.

## Deliverable

For each database, write two files to `scrum/tech/db/` (one pair per database when there are several, e.g. `main` for PostgreSQL and `cache` for Redis):

1. **`<name>.yaml`: the schema**, in the format of `${CLAUDE_PLUGIN_ROOT}/skills/db-design/schema-format.md` (read it before writing). It holds what the dashboard draws and checks: the tables or collections, every column with its type, nullability, default, constraints and description; primary keys, foreign keys (`ref`) and every index with the query it is `for`; DynamoDB keys, GSIs and item types; Redis key patterns with their TTL; the access patterns; and which columns are personal information (`pii`). The dashboard draws the ER diagram from the foreign keys and relations, so do not draw one by hand.
2. **`<name>.md`: the notes**, for what a schema cannot say:
   - the reasons for the main decisions (primary key type, denormalization, single-table or not, caching strategy)
   - how personal information is protected (encryption, masking, access) and when it is deleted
   - transactions and concurrency
   - **This change**: what changed relative to the previous version, the migration steps, the rollback method, and the impact on existing data

The dashboard reports an error in the schema (a typo in a field name, a `ref` to a column that does not exist, an unquoted value with a comma) at the top of the page; open `scrum/tech/db/` in the dashboard after writing and fix any error before requesting approval.

## Approval

Request approval (type `db-design`; the artifact is `scrum/tech/db/<name>.yaml`, and its notes are shown with it; include `--story`). In the summary, make clear: which tables were added or changed, whether existing data is affected, and whether there are changes that cannot be rolled back.

Changes that delete data or cannot be rolled back must be explained to the user specifically.

Write the migration scripts and the code only after approval. If the design turns out to need adjusting during implementation, update the design files first and then change the code, keeping them consistent (an item of the Definition of Done).
