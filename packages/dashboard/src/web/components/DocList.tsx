import { useState, type ReactNode } from 'react';
import { useI18n } from '@/i18n';
import { baseName } from '@/lib/format';
import { domId } from '@/lib/ids';
import type { FileEntry } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FileView } from './Artifact';
import { Card, CardContent } from './ui/card';

/** The directory shared by all the paths, with its trailing slash. */
function commonDir(paths: string[]) {
  let dir = paths[0]?.slice(0, paths[0].lastIndexOf('/') + 1) ?? '';
  while (dir && !paths.every((p) => p.startsWith(dir))) dir = dir.slice(0, dir.lastIndexOf('/', dir.length - 2) + 1);
  return dir;
}

/**
 * A reader with the file list on the left and the content on the right. The list is hidden when there is only one file.
 * Each entry is `<id>-<file name>`, where the file name is relative to the directory the files share.
 */
export function DocList({ id, files, empty, label = (f) => baseName(f.path), htmlHeight }: { id: string; files: FileEntry[]; empty: ReactNode; label?: (f: FileEntry) => string; htmlHeight?: number }) {
  const { t } = useI18n();
  const [selected, setSelected] = useState<string | null>(null);
  if (!files.length) return <>{empty}</>;
  const current = files.find((f) => f.path === selected) ?? files[0];
  const view = (
    <Card id={`${id}-view`} className="min-w-0">
      <CardContent className="pt-4"><FileView key={current.path} id={`${id}-file`} path={current.path} htmlHeight={htmlHeight} /></CardContent>
    </Card>
  );
  if (files.length === 1) return view;
  const dir = commonDir(files.map((f) => f.path));
  return (
    <div id={`${id}-reader`} className="grid gap-3 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <ul id={`${id}-files`} className="space-y-0.5 lg:sticky lg:top-4 lg:self-start" aria-label={t('artifact.files')}>
        {files.map((f) => (
          <li key={f.path}>
            <button
              id={domId(id, f.path.slice(dir.length))}
              type="button"
              aria-current={f.path === current.path ? 'true' : undefined}
              onClick={() => setSelected(f.path)}
              className={cn('w-full rounded-md px-2.5 py-2 text-left text-[13px] transition-colors', f.path === current.path ? 'bg-accent font-medium' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground')}
            >
              <span className="line-clamp-2 break-all">{label(f)}</span>
            </button>
          </li>
        ))}
      </ul>
      {view}
    </div>
  );
}
