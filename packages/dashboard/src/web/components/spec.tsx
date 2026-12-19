import type { ReactNode } from 'react';
import { useI18n } from '@/i18n';
import type { SchemaError } from '@/lib/strictYaml';
import { cn } from '@/lib/utils';
import { ErrorNote } from './bits';

/** Building blocks shared by the viewers of the plugin's structured design files (DB schemas, the CI/CD design). */

export const th = 'whitespace-nowrap px-3 py-2 text-left text-xs font-medium text-muted-foreground';
export const td = 'px-3 py-2 align-top';

export function Grid({ id, head, children }: { id: string; head: ReactNode[]; children: ReactNode }) {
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

export const Mono = ({ children, className }: { children: ReactNode; className?: string }) => <code className={cn('font-mono text-[12px]', className)}>{children}</code>;

/** A design file that does not follow its format: what is wrong and where, above the file itself. */
export function SchemaErrorView({ id, error, source }: { id: string; error: SchemaError; source: string }) {
  const { tx } = useI18n();
  return (
    <div id={id} className="space-y-2">
      <ErrorNote id={`${id}-error`} message={tx('schemaError', error.code, undefined, { where: error.where, detail: error.detail ?? '' })} />
      <pre id={`${id}-source`} className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">{source}</pre>
    </div>
  );
}
