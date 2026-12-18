import { ArrowRight, Clock, Database, KeyRound, Link2, ListTree, Network, NotebookText, Route, ShieldAlert, Table2 } from 'lucide-react';
import { lazy, Suspense, useMemo, useState, type ComponentType, type ReactNode, type SVGProps } from 'react';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { ErrorNote } from '../bits';
import { Badge } from '../ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { ErDiagram } from './ErDiagram';
import { parseDbSchema, type Column, type DbSchema, type Engine, type Table } from './parse';

const ENGINE_NAME: Record<Engine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  mariadb: 'MariaDB',
  sqlserver: 'SQL Server',
  oracle: 'Oracle',
  sqlite: 'SQLite',
  dynamodb: 'Amazon DynamoDB',
  mongodb: 'MongoDB',
  redis: 'Redis',
  other: '',
};
type Svg = ComponentType<SVGProps<SVGSVGElement>>;
const lazyIcon = (load: () => Promise<{ default: Svg }>) => lazy(load);
const ENGINE_ICON: Partial<Record<Engine, Svg>> = {
  postgresql: lazyIcon(() => import('@likec4/icons/tech/postgresql')),
  mysql: lazyIcon(() => import('@likec4/icons/tech/mysql')),
  mariadb: lazyIcon(() => import('@likec4/icons/tech/mariadb')),
  sqlserver: lazyIcon(() => import('@likec4/icons/tech/microsoft-sql-server')),
  oracle: lazyIcon(() => import('@likec4/icons/tech/oracle')),
  sqlite: lazyIcon(() => import('@likec4/icons/tech/sqlite')),
  dynamodb: lazyIcon(() => import('@likec4/icons/aws/dynamo-db')),
  mongodb: lazyIcon(() => import('@likec4/icons/tech/mongodb')),
  redis: lazyIcon(() => import('@likec4/icons/tech/redis')),
};

export type DbView = 'er' | 'tables' | 'keys' | 'access' | 'notes';

const th = 'whitespace-nowrap px-3 py-2 text-left text-xs font-medium text-muted-foreground';
const td = 'px-3 py-2 align-top';

function Grid({ id, head, children }: { id: string; head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table id={id} className="w-full text-sm">
        <thead className="border-b bg-muted/40">
          <tr>{head.map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr:last-child]:border-b-0">{children}</tbody>
      </table>
    </div>
  );
}

const Mono = ({ children, className }: { children: ReactNode; className?: string }) => <code className={cn('font-mono text-[12px]', className)}>{children}</code>;

function PiiBadge({ value }: { value: true | string }) {
  const { t } = useI18n();
  return (
    <Badge variant="danger" className="gap-1" title={value === true ? undefined : value}>
      <ShieldAlert className="size-3" /> {t('db.pii')}
    </Badge>
  );
}

function ColumnName({ c, table }: { c: Column; table: Table }) {
  const key = c.pk || c.name === table.key?.pk || c.name === table.key?.sk;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {key ? <KeyRound className="size-3.5 text-warning" aria-hidden /> : c.ref ? <Link2 className="size-3.5 text-info" aria-hidden /> : <span className="inline-block size-3.5" />}
      <Mono className={cn(key && 'font-semibold')}>{c.name}</Mono>
    </span>
  );
}

function TableDetail({ id, schema, table, onSelect }: { id: string; schema: DbSchema; table: Table; onSelect: (t: string) => void }) {
  const { t } = useI18n();
  const related = schema.relations.filter((r) => r.from === table.name || r.to === table.name || table.entities.some((e) => e.name === r.from || e.name === r.to));
  const patterns = schema.accessPatterns.filter((a) => a.table === table.name);
  const dynamo = schema.engine === 'dynamodb';

  return (
    <div id={id} className="min-w-0 space-y-5">
      <header className="space-y-1.5">
        <h3 id={`${id}-name`} className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          <Mono className="text-base">{table.name}</Mono>
          {table.key && (
            <Badge variant="warning" className="gap-1 font-mono">
              <KeyRound className="size-3" /> {table.key.pk}
              {table.key.sk && ` + ${table.key.sk}`}
            </Badge>
          )}
          {table.ttl && (
            <Badge variant="outline" className="gap-1 font-mono">
              <Clock className="size-3" /> TTL: {table.ttl}
            </Badge>
          )}
        </h3>
        {table.description && <p className="text-sm text-muted-foreground">{table.description}</p>}
      </header>

      {table.columns.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{dynamo ? t('db.attributes') : t('db.columns')}</h4>
          <Grid id={`${id}-columns`} head={[t('db.colName'), t('db.colType'), ...(dynamo ? [] : [t('db.colNull'), t('db.colDefault')]), t('db.colConstraints'), t('db.colDescription')]}>
            {table.columns.map((c) => (
              <tr key={c.name} id={domId(id, 'column', c.name)}>
                <td className={td}><ColumnName c={c} table={table} /></td>
                <td className={td}><Mono className="text-muted-foreground">{c.type}</Mono></td>
                {!dynamo && <td className={cn(td, 'whitespace-nowrap text-xs')}>{c.nullable ? <span className="text-muted-foreground">NULL</span> : <span className="font-medium">NOT NULL</span>}</td>}
                {!dynamo && <td className={td}>{c.default ? <Mono>{c.default}</Mono> : <span className="text-muted-foreground">—</span>}</td>}
                <td className={td}>
                  <div className="flex flex-wrap gap-1">
                    {c.pk && <Badge variant="warning">PK</Badge>}
                    {c.unique && <Badge variant="info">UNIQUE</Badge>}
                    {c.ref && (
                      <button type="button" onClick={() => onSelect(c.ref!.table)} className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[11px] text-info hover:bg-accent" title={c.onDelete ? `ON DELETE ${c.onDelete.toUpperCase()}` : undefined}>
                        FK <ArrowRight className="size-3" /> {c.ref.table}.{c.ref.column}
                        {c.onDelete && <span className="text-muted-foreground"> · {c.onDelete}</span>}
                      </button>
                    )}
                    {c.check && <Badge variant="outline" className="font-mono">CHECK ({c.check})</Badge>}
                  </div>
                </td>
                <td className={cn(td, 'min-w-48 text-[13px]')}>
                  <div className="space-y-1">
                    {c.description && <p>{c.description}</p>}
                    {c.pii && (
                      <p className="flex items-start gap-1.5">
                        <PiiBadge value={c.pii} />
                        {c.pii !== true && <span className="text-xs text-muted-foreground">{c.pii}</span>}
                      </p>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </Grid>
        </section>
      )}

      {table.entities.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t('db.entities')}</h4>
          <Grid id={`${id}-entities`} head={[t('db.entity'), table.key?.pk ?? 'PK', table.key?.sk ?? 'SK', t('db.indexKeys'), t('db.attributes')]}>
            {table.entities.map((e) => (
              <tr key={e.name} id={domId(id, 'entity', e.name)}>
                <td className={td}>
                  <p className="font-medium">{e.name}</p>
                  {e.description && <p className="text-xs text-muted-foreground">{e.description}</p>}
                </td>
                <td className={td}><Mono>{e.pk ?? '—'}</Mono></td>
                <td className={td}><Mono>{e.sk ?? '—'}</Mono></td>
                <td className={td}>
                  {e.indexKeys.length ? e.indexKeys.map((k) => <p key={k.name}><span className="text-xs text-muted-foreground">{k.name.toUpperCase()}</span> <Mono>{k.value}</Mono></p>) : <span className="text-muted-foreground">—</span>}
                </td>
                <td className={td}><div className="flex flex-wrap gap-1">{e.attributes.map((a) => <Badge key={a} variant="outline" className="font-mono">{a}</Badge>)}</div></td>
              </tr>
            ))}
          </Grid>
        </section>
      )}

      {table.indexes.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t('db.indexes')}</h4>
          <Grid id={`${id}-indexes`} head={[t('db.indexName'), t('db.indexKey'), t('db.indexCondition'), t('db.indexFor')]}>
            {table.indexes.map((x) => (
              <tr key={x.name} id={domId(id, 'index', x.name)}>
                <td className={td}>
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Mono className="font-medium">{x.name}</Mono>
                    {x.unique && <Badge variant="info">UNIQUE</Badge>}
                    {x.type && <Badge variant="outline">{x.type}</Badge>}
                  </span>
                </td>
                <td className={td}>
                  {x.pk ? (
                    <Mono>
                      {x.pk}
                      {x.sk && ` + ${x.sk}`}
                      {x.projection && <span className="text-muted-foreground"> · {x.projection}</span>}
                    </Mono>
                  ) : (
                    <Mono>({x.columns.join(', ')})</Mono>
                  )}
                </td>
                <td className={td}>{x.where ? <Mono>WHERE {x.where}</Mono> : <span className="text-muted-foreground">—</span>}</td>
                <td className={cn(td, 'text-[13px]')}>{x.for ?? <Badge variant="warning">{t('db.indexNoPurpose')}</Badge>}</td>
              </tr>
            ))}
          </Grid>
        </section>
      )}

      {related.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t('db.relations')}</h4>
          <ul id={`${id}-relations`} className="space-y-1 text-sm">
            {related.map((r, i) => (
              <li key={i} className="flex flex-wrap items-center gap-1.5">
                <button type="button" className="font-mono text-info hover:underline" onClick={() => onSelect(r.from)}>{r.from}</button>
                <span className="text-xs text-muted-foreground">{t(`db.relation.${r.type}` as 'db.relation.one-to-many')}</span>
                <button type="button" className="font-mono text-info hover:underline" onClick={() => onSelect(r.to)}>{r.to}</button>
                {(r.label || r.via) && <span className="text-xs text-muted-foreground">({r.label ?? r.via})</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {patterns.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t('db.accessPatterns')}</h4>
          <AccessTable id={`${id}-access`} schema={schema} rows={patterns} hideTable />
        </section>
      )}
    </div>
  );
}

function AccessTable({ id, schema, rows, hideTable, onSelect }: { id: string; schema: DbSchema; rows: DbSchema['accessPatterns']; hideTable?: boolean; onSelect?: (t: string) => void }) {
  const { t } = useI18n();
  const tables = new Set(schema.tables.map((x) => x.name));
  // Redis has no indexes: the pattern names a key, so the column would only repeat "primary key".
  const showIndex = schema.engine !== 'redis' || rows.some((a) => a.index);
  return (
    <Grid id={id} head={[t('db.apName'), ...(hideTable ? [] : [t('db.apTable')]), ...(showIndex ? [t('db.apIndex')] : []), t('db.apCondition'), t('db.apFrequency')]}>
      {rows.map((a, i) => (
        <tr key={i} id={domId(id, i)}>
          <td className={cn(td, 'font-medium')}>{a.name}</td>
          {!hideTable && (
            <td className={td}>
              {a.table && tables.has(a.table) && onSelect ? (
                <button type="button" className="font-mono text-[12px] text-info hover:underline" onClick={() => onSelect(a.table!)}>{a.table}</button>
              ) : (
                <Mono>{a.table ?? '—'}</Mono>
              )}
            </td>
          )}
          {showIndex && <td className={td}>{a.index ? <Mono>{a.index}</Mono> : <span className="text-xs text-muted-foreground">{t('db.apPrimaryKey')}</span>}</td>}
          <td className={td}>{a.condition ? <Mono>{a.condition}</Mono> : '—'}</td>
          <td className={cn(td, 'whitespace-nowrap text-[13px] text-muted-foreground')}>{a.frequency ?? '—'}</td>
        </tr>
      ))}
    </Grid>
  );
}

export interface DbSchemaProps {
  id: string;
  source: string;
  /** The Markdown notes of the database (design reasons, changes, migration), shown in their own tab. */
  notes?: ReactNode;
  view?: DbView;
  table?: string;
  onNavigate?: (view: DbView, table?: string) => void;
}

/** A database schema file shown as an ER diagram, a browsable list of tables, the Redis keys and the access patterns. */
export function DbSchemaView({ id, source, notes, view, table, onNavigate }: DbSchemaProps) {
  const { t, tx } = useI18n();
  const parsed = useMemo(() => parseDbSchema(source), [source]);
  // Without a parent that keeps the state in the URL (e.g. in an approval), the view and the table are local.
  const [localView, setLocalView] = useState<DbView>('er');
  const [localTable, setLocalTable] = useState<string | undefined>();

  if (!parsed.ok) {
    const e = parsed.error;
    return (
      <div id={id} className="space-y-2">
        <ErrorNote id={`${id}-error`} message={tx('db.error', e.code, undefined, { where: e.where, detail: e.detail ?? '' })} />
        <pre id={`${id}-source`} className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">{source}</pre>
      </div>
    );
  }
  const s = parsed.schema;
  const hasEr = s.tables.length > 0;
  const tabs: DbView[] = [...(hasEr ? (['er'] as const) : []), ...(s.tables.length ? (['tables'] as const) : []), ...(s.keys.length ? (['keys'] as const) : []), ...(s.accessPatterns.length ? (['access'] as const) : []), ...(notes ? (['notes'] as const) : [])];
  const requested = view ?? localView;
  const current = tabs.includes(requested) ? requested : tabs[0];
  const selectedName = table ?? localTable;
  const selected = s.tables.find((x) => x.name === selectedName) ?? s.tables[0];
  const go = (v: DbView, tbl?: string) => {
    if (onNavigate) onNavigate(v, tbl);
    else {
      setLocalView(v);
      if (tbl !== undefined) setLocalTable(tbl);
    }
  };
  // A click on an entity opens the table it is stored in.
  const openTable = (name: string) => go('tables', s.tables.find((x) => x.name === name || x.entities.some((e) => e.name === name))?.name ?? name);
  const Icon = ENGINE_ICON[s.engine];
  const columnCount = s.tables.reduce((n, x) => n + x.columns.length, 0);
  const piiCount = s.tables.reduce((n, x) => n + x.columns.filter((c) => c.pii).length, 0) + s.keys.filter((k) => k.pii).length;

  return (
    <div id={id} className="space-y-4">
      <header id={`${id}-header`} className="flex flex-wrap items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-card p-1.5">
          {Icon ? (
            <Suspense fallback={<Database className="size-5 text-muted-foreground" />}>
              <Icon width="100%" height="100%" />
            </Suspense>
          ) : (
            <Database className="size-5 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-name`} className="text-base font-semibold">{s.name}</h2>
          <p className="text-xs text-muted-foreground">{ENGINE_NAME[s.engine] || t('db.engineOther')}</p>
          {s.description && <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>}
        </div>
        <div id={`${id}-stats`} className="flex flex-wrap gap-1.5">
          {s.tables.length > 0 && <Badge variant="outline">{t('db.statTables', { count: s.tables.length })}</Badge>}
          {columnCount > 0 && <Badge variant="outline">{t('db.statColumns', { count: columnCount })}</Badge>}
          {s.keys.length > 0 && <Badge variant="outline">{t('db.statKeys', { count: s.keys.length })}</Badge>}
          {piiCount > 0 && (
            <Badge variant="danger" className="gap-1">
              <ShieldAlert className="size-3" /> {t('db.statPii', { count: piiCount })}
            </Badge>
          )}
        </div>
      </header>

      <Tabs idPrefix={id} value={current} onValueChange={(v) => go(v as DbView)}>
        <TabsList>
          {hasEr && <TabsTrigger value="er"><Network /> {t('db.tabEr')}</TabsTrigger>}
          {s.tables.length > 0 && <TabsTrigger value="tables"><Table2 /> {t('db.tabTables', { count: s.tables.length })}</TabsTrigger>}
          {s.keys.length > 0 && <TabsTrigger value="keys"><KeyRound /> {t('db.tabKeys', { count: s.keys.length })}</TabsTrigger>}
          {s.accessPatterns.length > 0 && <TabsTrigger value="access"><Route /> {t('db.tabAccess', { count: s.accessPatterns.length })}</TabsTrigger>}
          {notes && <TabsTrigger value="notes"><NotebookText /> {t('db.tabNotes')}</TabsTrigger>}
        </TabsList>

        {hasEr && (
          <TabsContent value="er" className="rounded-lg border bg-card p-3">
            <ErDiagram id={`${id}-er`} schema={s} onSelect={openTable} />
            <p className="mt-2 text-xs text-muted-foreground">{t('db.erHint')}</p>
          </TabsContent>
        )}

        {s.tables.length > 0 && selected && (
          <TabsContent value="tables">
            <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
              <ul id={`${id}-table-list`} className="space-y-0.5 lg:sticky lg:top-4 lg:self-start" aria-label={t('db.tabTables', { count: s.tables.length })}>
                {s.tables.map((x) => (
                  <li key={x.name}>
                    <button
                      id={domId(id, 'table', x.name)}
                      type="button"
                      aria-current={x.name === selected.name ? 'true' : undefined}
                      onClick={() => go('tables', x.name)}
                      className={cn('flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors', x.name === selected.name ? 'bg-accent font-medium' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground')}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <ListTree className="size-3.5 shrink-0" aria-hidden />
                        <span className="truncate font-mono">{x.name}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{x.columns.length}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="rounded-lg border bg-card p-4">
                <TableDetail id={domId(id, 'detail', selected.name)} schema={s} table={selected} onSelect={openTable} />
              </div>
            </div>
          </TabsContent>
        )}

        {s.keys.length > 0 && (
          <TabsContent value="keys">
            <Grid id={`${id}-keys`} head={[t('db.keyPattern'), t('db.keyType'), 'TTL', t('db.keyPurpose'), t('db.keyFields')]}>
              {s.keys.map((k) => (
                <tr key={k.pattern} id={domId(id, 'key', k.pattern)}>
                  <td className={td}><Mono className="font-medium">{k.pattern}</Mono></td>
                  <td className={td}><Badge variant="outline">{k.type}</Badge></td>
                  <td className={cn(td, 'whitespace-nowrap')}>{k.ttl ? <Mono>{k.ttl}</Mono> : <Badge variant="warning">{t('db.keyNoTtl')}</Badge>}</td>
                  <td className={cn(td, 'text-[13px]')}>
                    {k.purpose ?? '—'}
                    {k.pii && <p className="mt-1 flex items-start gap-1.5"><PiiBadge value={k.pii} />{k.pii !== true && <span className="text-xs text-muted-foreground">{k.pii}</span>}</p>}
                  </td>
                  <td className={td}><div className="flex flex-wrap gap-1">{k.fields.length ? k.fields.map((f) => <Badge key={f} variant="outline" className="font-mono">{f}</Badge>) : '—'}</div></td>
                </tr>
              ))}
            </Grid>
          </TabsContent>
        )}

        {s.accessPatterns.length > 0 && (
          <TabsContent value="access">
            <AccessTable id={`${id}-access`} schema={s} rows={s.accessPatterns} onSelect={(x) => go('tables', x)} />
          </TabsContent>
        )}

        {notes && <TabsContent value="notes" className="rounded-lg border bg-card p-4">{notes}</TabsContent>}
      </Tabs>
    </div>
  );
}
