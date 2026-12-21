// The mockup panel: not part of the product. It floats over the app and lets the reviewer go to any page, switch the
// page's state, see where the page leads, and view the app at the widths of the design system's breakpoints.
import { ArrowRight, ChevronDown, Layers, Monitor, MoveDiagonal, Smartphone, Tablet, Maximize } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { PAGES, type PageDef } from './pages';
import { pageAt, usePageState } from './runtime';

/** The widths of the design system's breakpoints; `null` is the window's own width. */
export const WIDTHS = [
  { id: 'phone', label: 'Phone', px: 390, icon: Smartphone },
  { id: 'tablet', label: 'Tablet', px: 768, icon: Tablet },
  { id: 'desktop', label: 'Desktop', px: 1280, icon: Monitor },
  { id: 'full', label: 'Window', px: null, icon: Maximize },
] as const;
export type WidthId = (typeof WIDTHS)[number]['id'];

const CORNERS = ['bottom-right', 'bottom-left', 'top-left', 'top-right'] as const;
const CORNER_CLASS: Record<(typeof CORNERS)[number], string> = {
  'bottom-right': 'bottom-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'top-left': 'top-4 left-4',
  'top-right': 'top-4 right-4',
};

/** The pages grouped by Story, in the order the Stories first appear. */
function byStory(): [string, PageDef[]][] {
  const groups = new Map<string, PageDef[]>();
  for (const p of PAGES) for (const s of p.stories) groups.set(s, [...(groups.get(s) ?? []), p]);
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
}

function Heading({ children }: { children: string }) {
  return <h3 className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{children}</h3>;
}

export function Panel({ width, onWidth }: { width: WidthId; onWidth: (w: WidthId) => void }) {
  const [open, setOpen] = useState(true);
  const [corner, setCorner] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const page = pageAt(location.pathname);
  const state = usePageState(page?.id ?? '');
  const go = (p: PageDef, s?: string) => navigate(`${p.route}${s ? `?state=${s}` : ''}`);
  const place = CORNER_CLASS[CORNERS[corner]];
  // Keep the current page visible in the list when the user moves to a page further down.
  const pageList = useRef<HTMLElement>(null);
  useEffect(() => {
    pageList.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, [page?.id, open]);

  if (!open) {
    return (
      <div className={cn('fixed z-[100]', place)} data-mockup-panel>
        <Button variant="outline" className="border-2 border-dashed border-primary shadow-lg" onClick={() => setOpen(true)} aria-expanded={false}>
          <Layers /> Mockup{page ? `: ${page.title}` : ''}
        </Button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Mockup panel (not part of the product)"
      data-mockup-panel
      className={cn('fixed z-[100] flex max-h-[calc(100vh-2rem)] w-72 flex-col rounded-xl border-2 border-dashed border-primary bg-popover text-popover-foreground text-sm shadow-2xl', place)}
    >
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <Badge>Mockup</Badge>
        <span className="flex-1 truncate text-xs text-muted-foreground">Not in the product</span>
        <Button variant="ghost" size="icon-sm" title="Move to the next corner" aria-label="Move to the next corner" onClick={() => setCorner((c) => (c + 1) % CORNERS.length)}>
          <MoveDiagonal />
        </Button>
        <Button variant="ghost" size="icon-sm" title="Collapse" aria-label="Collapse" aria-expanded onClick={() => setOpen(false)}>
          <ChevronDown />
        </Button>
      </header>

      <div className="space-y-3 overflow-y-auto p-3">
        <section>
          <Heading>Page</Heading>
          <nav ref={pageList} aria-label="Pages" className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {byStory().map(([story, pages]) => (
              <div key={story}>
                <div className="font-mono text-[11px] text-muted-foreground">{story}</div>
                {pages.map((p) => (
                  <Button
                    key={p.id}
                    variant={p.id === page?.id ? 'secondary' : 'ghost'}
                    size="sm"
                    className="w-full justify-start"
                    aria-current={p.id === page?.id ? 'page' : undefined}
                    onClick={() => go(p)}
                  >
                    <span className="truncate">{p.title}</span>
                  </Button>
                ))}
              </div>
            ))}
          </nav>
        </section>

        {page && (
          <>
            <Separator />
            <section>
              <Heading>State</Heading>
              <div role="group" aria-label="States of this page" className="flex flex-wrap gap-1.5">
                {page.states.map((s) => (
                  <Button key={s.id} variant={s.id === state ? 'default' : 'outline'} size="xs" aria-pressed={s.id === state} onClick={() => go(page, s.id)}>
                    {s.label}
                  </Button>
                ))}
              </div>
            </section>
          </>
        )}

        {page && page.links.length > 0 && (
          <>
            <Separator />
            <section>
              <Heading>Leads to</Heading>
              <ul className="space-y-1">
                {page.links.map((l) => {
                  const target = PAGES.find((p) => p.id === l.to);
                  return (
                    <li key={l.to}>
                      <button type="button" className="group flex w-full items-start gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-accent" onClick={() => target && go(target)}>
                        <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                        <span>
                          <span className="font-medium group-hover:underline">{target?.title ?? l.to}</span>
                          <span className="block text-xs text-muted-foreground">{l.trigger}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}

        <Separator />
        <section>
          <Heading>Width</Heading>
          <div role="group" aria-label="Width" className="grid grid-cols-4 gap-1">
            {WIDTHS.map((w) => (
              <Button
                key={w.id}
                variant={w.id === width ? 'default' : 'outline'}
                size="sm"
                className="h-auto flex-col gap-0.5 py-1.5"
                aria-pressed={w.id === width}
                title={w.px ? `${w.px} px` : 'The width of this window'}
                onClick={() => onWidth(w.id)}
              >
                <w.icon />
                <span className="text-[10px]">{w.label}</span>
              </Button>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}
