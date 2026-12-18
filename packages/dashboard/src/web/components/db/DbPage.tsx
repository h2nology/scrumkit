import { Database, FileText } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '@/i18n';
import { baseName, stripExt } from '@/lib/format';
import { domId } from '@/lib/ids';
import { useFiles, useFileText } from '@/lib/store';
import { cn } from '@/lib/utils';
import { FileView } from '../Artifact';
import { Empty, ErrorNote, Loading } from '../bits';
import { Card, CardContent } from '../ui/card';
import { DbSchemaView, type DbView } from './DbSchema';

const DIR = 'scrum/tech/db/';
const isSchema = (p: string) => /\.ya?ml$/i.test(p);

/** A schema file with its notes (the .md of the same name), read from scrum/. */
export function DbSchemaFile({ id, path, view, table, onNavigate }: { id: string; path: string; view?: DbView; table?: string; onNavigate?: (view: DbView, table?: string) => void }) {
  const { errorText } = useI18n();
  const file = useFileText(path);
  const notesPath = path.replace(/\.ya?ml$/i, '.md');
  const notes = useFiles(notesPath, '.md').some((f) => f.path === notesPath);
  if (file.error != null) return <ErrorNote id={`${id}-error`} message={errorText(file.error)} />;
  if (file.text === null) return <Loading id={`${id}-loading`} />;
  return <DbSchemaView id={id} source={file.text} view={view} table={table} onNavigate={onNavigate} notes={notes ? <FileView id={`${id}-notes`} path={notesPath} /> : undefined} />;
}

/**
 * The DB tab: every database described in scrum/tech/db/<name>.yaml, with the .md of the same name as its notes.
 * Markdown or HTML files without a schema (designs written before the schema format) are listed too.
 * The database, the view and the table are kept in the URL (?db=&view=&table=).
 */
export function DbPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const files = useFiles(DIR);
  const schemas = files.filter((f) => isSchema(f.path));
  const schemaBases = new Set(schemas.map((f) => stripExt(f.path)));
  const docs = files.filter((f) => /\.(md|html?)$/i.test(f.path) && !schemaBases.has(stripExt(f.path)));
  const entries = [...schemas, ...docs];

  if (!entries.length) return <Empty id="tech-db-empty" icon={Database} title={t('tech.dbEmptyTitle')} hint={t('tech.dbEmptyHint')} />;

  const current = entries.find((f) => stripExt(baseName(f.path)) === params.get('db')) ?? entries[0];
  const select = (next: Record<string, string | undefined>) => {
    const merged = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) v === undefined ? merged.delete(k) : merged.set(k, v);
    setParams(merged, { replace: true });
  };

  const view = isSchema(current.path) ? (
    <DbSchemaFile
      key={current.path}
      id={domId('tech-db', stripExt(baseName(current.path)))}
      path={current.path}
      view={(params.get('view') as DbView | null) ?? undefined}
      table={params.get('table') ?? undefined}
      onNavigate={(v, table) => select({ view: v, ...(table !== undefined ? { table } : {}) })}
    />
  ) : (
    <Card id="tech-db-doc"><CardContent className="pt-4"><FileView key={current.path} id={domId('tech-db', baseName(current.path))} path={current.path} /></CardContent></Card>
  );

  if (entries.length === 1) return <div id="tech-db">{view}</div>;
  return (
    <div id="tech-db" className="space-y-4">
      <nav id="tech-db-databases" aria-label={t('db.databases')} className="flex flex-wrap gap-1.5">
        {entries.map((f) => {
          const name = stripExt(baseName(f.path));
          const on = f.path === current.path;
          const Icon = isSchema(f.path) ? Database : FileText;
          return (
            <button
              key={f.path}
              id={domId('tech-db-database', name)}
              type="button"
              aria-current={on ? 'true' : undefined}
              onClick={() => select({ db: name, view: undefined, table: undefined })}
              className={cn('inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] transition-colors', on ? 'border-primary bg-accent font-medium' : 'bg-card text-muted-foreground hover:text-foreground')}
            >
              <Icon className="size-3.5" aria-hidden /> {baseName(f.path)}
            </button>
          );
        })}
      </nav>
      {view}
    </div>
  );
}
