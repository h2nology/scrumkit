import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { parse } from 'yaml';
import { useI18n } from '@/i18n';
import { domId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { Empty, ErrorNote } from './bits';
import { Badge } from './ui/badge';

type Obj = Record<string, any>;
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'] as const;
const METHOD_STYLE: Record<string, string> = {
  get: 'bg-info-soft text-info',
  post: 'bg-success-soft text-success',
  put: 'bg-warning-soft text-warning',
  patch: 'bg-warning-soft text-warning',
  delete: 'bg-danger-soft text-destructive',
};

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

function deref(doc: Obj, node: unknown, seen: string[] = []): { schema: Obj | null; name: string | null } {
  if (!isObj(node)) return { schema: null, name: null };
  const ref = node.$ref;
  if (typeof ref !== 'string') return { schema: node, name: null };
  if (!ref.startsWith('#/') || seen.includes(ref)) return { schema: null, name: ref.split('/').pop() ?? ref };
  let cur: unknown = doc;
  for (const part of ref.slice(2).split('/')) cur = isObj(cur) ? cur[part.replace(/~1/g, '/').replace(/~0/g, '~')] : undefined;
  const next = deref(doc, cur, [...seen, ref]);
  return { schema: next.schema, name: ref.split('/').pop() ?? null };
}

function typeLabel(doc: Obj, node: unknown): string {
  const { schema, name } = deref(doc, node);
  if (name) return name;
  if (!schema) return 'any';
  if (schema.type === 'array') return `${typeLabel(doc, schema.items)}[]`;
  if (Array.isArray(schema.enum)) return schema.enum.map((e: unknown) => JSON.stringify(e)).join(' | ');
  for (const k of ['oneOf', 'anyOf', 'allOf']) {
    if (Array.isArray(schema[k])) return schema[k].map((s: unknown) => typeLabel(doc, s)).join(k === 'allOf' ? ' & ' : ' | ');
  }
  const t = Array.isArray(schema.type) ? schema.type.join(' | ') : schema.type;
  return `${t ?? (schema.properties ? 'object' : 'any')}${schema.format ? ` (${schema.format})` : ''}`;
}

function constraints(s: Obj): string {
  const out: string[] = [];
  for (const k of ['minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'default']) if (s[k] !== undefined) out.push(`${k}: ${s[k]}`);
  return out.join(', ');
}

function SchemaView({ id, doc, node, depth = 0 }: { id: string; doc: Obj; node: unknown; depth?: number }) {
  const { t } = useI18n();
  const { schema, name } = deref(doc, node);
  if (!schema) return <span className="font-mono text-xs text-muted-foreground">{name ?? 'any'}</span>;
  const target = schema.type === 'array' ? deref(doc, schema.items).schema : schema;
  const props = isObj(target?.properties) ? target!.properties : null;
  if (!props || depth > 4) {
    return (
      <span className="font-mono text-xs">
        {typeLabel(doc, node)}
        {constraints(schema) && <span className="ml-2 text-muted-foreground">{constraints(schema)}</span>}
      </span>
    );
  }
  const required: string[] = Array.isArray(target?.required) ? target!.required : [];
  return (
    <div>
      <div className="mb-1 font-mono text-xs text-muted-foreground">{typeLabel(doc, node)}</div>
      <table id={id} className="w-full border-collapse text-xs">
        <tbody>
          {Object.entries(props).map(([key, sub]) => {
            const d = deref(doc, sub).schema;
            const nested = d && (isObj(d.properties) || (d.type === 'array' && isObj(deref(doc, d.items).schema?.properties)));
            return (
              <tr key={key} className="border-t align-top first:border-t-0">
                <td className="w-40 py-1.5 pr-3 font-mono">
                  {key}
                  {required.includes(key) && <span className="ml-0.5 text-destructive" title={t('openapi.required')}>*</span>}
                </td>
                <td className="py-1.5">
                  {nested ? <SchemaView id={domId(id, key)} doc={doc} node={sub} depth={depth + 1} /> : (
                    <>
                      <span className="font-mono text-muted-foreground">{typeLabel(doc, sub)}</span>
                      {d && constraints(d) && <span className="ml-2 text-muted-foreground">{constraints(d)}</span>}
                      {d?.description && <span className="ml-2">{String(d.description)}</span>}
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function contentSchema(content: unknown): { type: string; schema: unknown } | null {
  if (!isObj(content)) return null;
  const type = Object.keys(content).find((k) => k.includes('json')) ?? Object.keys(content)[0];
  return type && isObj(content[type]) ? { type, schema: content[type].schema } : null;
}

function Operation({ id, doc, path, method, op, shared }: { id: string; doc: Obj; path: string; method: string; op: Obj; shared: unknown[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const params = [...shared, ...(Array.isArray(op.parameters) ? op.parameters : [])].map((p) => deref(doc, p).schema).filter(isObj);
  const body = contentSchema(deref(doc, op.requestBody).schema?.content);
  const responses = isObj(op.responses) ? Object.entries(op.responses) : [];
  return (
    <div id={id} className="border-t first:border-t-0">
      <button id={`${id}-toggle`} type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/50" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} aria-hidden />
        <span className={cn('w-16 shrink-0 rounded px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold uppercase', METHOD_STYLE[method] ?? 'bg-muted')}>{method}</span>
        <span className="font-mono text-[13px]">{path}</span>
        <span className="truncate text-xs text-muted-foreground">{op.summary ?? op.operationId ?? ''}</span>
        {op.deprecated && <Badge variant="warning">{t('openapi.deprecated')}</Badge>}
      </button>
      {open && (
        <div id={`${id}-details`} className="space-y-4 border-t bg-muted/20 px-4 py-3 pl-10">
          {op.description && <p className="text-xs text-muted-foreground">{String(op.description)}</p>}
          {params.length > 0 && (
            <div id={`${id}-parameters`}>
              <h5 className="mb-1 text-xs font-semibold">{t('openapi.parameters')}</h5>
              <table id={`${id}-parameters-table`} className="w-full text-xs">
                <tbody>
                  {params.map((p, i) => (
                    <tr key={i} className="border-t first:border-t-0">
                      <td className="w-40 py-1.5 pr-3 font-mono">{p.name}{p.required && <span className="text-destructive">*</span>}</td>
                      <td className="w-20 py-1.5 text-muted-foreground">{p.in}</td>
                      <td className="py-1.5 font-mono text-muted-foreground">{typeLabel(doc, p.schema)}</td>
                      <td className="py-1.5">{p.description ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {body && (
            <div id={`${id}-request`}>
              <h5 className="mb-1 text-xs font-semibold">{t('openapi.request')} <span className="font-normal text-muted-foreground">{body.type}</span></h5>
              <SchemaView id={`${id}-request-schema`} doc={doc} node={body.schema} />
            </div>
          )}
          <div id={`${id}-responses`}>
            <h5 className="mb-1 text-xs font-semibold">{t('openapi.responses')}</h5>
            {responses.length === 0 && <p className="text-xs text-muted-foreground">{t('openapi.notDefined')}</p>}
            <div className="space-y-2">
              {responses.map(([code, r]) => {
                const res = deref(doc, r).schema;
                const c = contentSchema(res?.content);
                return (
                  <div key={code} id={domId(id, 'response', code)} className="rounded-md border bg-card p-2.5">
                    <div className="flex items-center gap-2 text-xs">
                      <Badge variant={code.startsWith('2') ? 'success' : code.startsWith('4') || code.startsWith('5') ? 'danger' : 'secondary'}>{code}</Badge>
                      <span>{res?.description ?? ''}</span>
                    </div>
                    {c && <div className="mt-2"><SchemaView id={domId(id, 'response', code, 'schema')} doc={doc} node={c.schema} /></div>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A readable view of an OpenAPI document: operations grouped by tag; expanding one shows its parameters and its request and response schemas.
 * An operation is `<id>-op-<operationId>`, or `<id>-op-<method>-<path>` when it has no operationId.
 */
export function OpenApi({ id, source }: { id: string; source: string }) {
  const { t } = useI18n();
  const parsed = useMemo(() => {
    try {
      const doc = parse(source);
      return isObj(doc) ? { doc } : { error: t('openapi.notOpenApi') };
    } catch (e) {
      return { error: t('openapi.yamlError', { message: (e as Error).message }) };
    }
  }, [source, t]);
  if ('error' in parsed) return <ErrorNote id={`${id}-error`} message={parsed.error ?? ''} />;
  const { doc } = parsed;

  const groups = new Map<string, { path: string; method: string; op: Obj; shared: unknown[] }[]>();
  for (const [path, item] of Object.entries(isObj(doc.paths) ? doc.paths : {})) {
    if (!isObj(item)) continue;
    for (const method of METHODS) {
      const op = item[method];
      if (!isObj(op)) continue;
      const tag = Array.isArray(op.tags) && op.tags.length ? String(op.tags[0]) : t('openapi.untagged');
      if (!groups.has(tag)) groups.set(tag, []);
      groups.get(tag)!.push({ path, method, op, shared: Array.isArray(item.parameters) ? item.parameters : [] });
    }
  }
  const tagInfo = new Map<string, string>((Array.isArray(doc.tags) ? doc.tags : []).filter(isObj).map((t: Obj) => [String(t.name), String(t.description ?? '')]));
  const schemas = isObj(doc.components?.schemas) ? Object.entries(doc.components.schemas) : [];

  return (
    <div id={id} className="space-y-5">
      <div id={`${id}-info`} className="flex flex-wrap items-center gap-2">
        <h3 id={`${id}-title`} className="text-base font-semibold">{doc.info?.title ?? 'API'}</h3>
        {doc.info?.version && <Badge variant="outline">v{String(doc.info.version)}</Badge>}
        {doc.openapi && <Badge variant="outline">OpenAPI {String(doc.openapi)}</Badge>}
      </div>
      {groups.size === 0 && <Empty id={`${id}-empty`} title={t('openapi.noPathsTitle')} hint={t('openapi.noPathsHint')} />}
      {[...groups.entries()].map(([tag, ops]) => (
        <section key={tag} id={domId(id, 'tag', tag)}>
          <h4 id={domId(id, 'tag', tag, 'title')} className="mb-1.5 text-sm font-semibold">
            {tag} {tagInfo.get(tag) && <span className="ml-1 text-xs font-normal text-muted-foreground">{tagInfo.get(tag)}</span>}
          </h4>
          <div id={domId(id, 'tag', tag, 'operations')} className="overflow-hidden rounded-lg border bg-card">
            {ops.map((o) => <Operation key={o.method + o.path} id={typeof o.op.operationId === 'string' && o.op.operationId ? domId(id, 'op', o.op.operationId) : domId(id, 'op', o.method, o.path)} doc={doc} {...o} />)}
          </div>
        </section>
      ))}
      {schemas.length > 0 && (
        <section id={`${id}-schemas`}>
          <h4 id={`${id}-schemas-title`} className="mb-1.5 text-sm font-semibold">{t('openapi.schemas')}</h4>
          <div className="grid gap-3 lg:grid-cols-2">
            {schemas.map(([name, s]) => (
              <div key={name} id={domId(id, 'schema', name)} className="rounded-lg border bg-card p-3">
                <div className="mb-1 font-mono text-[13px] font-semibold">{name}</div>
                <SchemaView id={domId(id, 'schema', name, 'properties')} doc={doc} node={s} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
