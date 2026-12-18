import { useEffect, useId, useState } from 'react';
import { useI18n } from '@/i18n';
import { useTheme } from '@/lib/theme';

let counter = 0;

/** Renders a Mermaid diagram. mermaid is large, so it is loaded only when needed. */
export function Mermaid({ id, code }: { id: string; code: string }) {
  const { dark } = useTheme();
  const { t } = useI18n();
  const baseId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: dark ? 'dark' : 'neutral',
          fontFamily: 'inherit',
          suppressErrorRendering: true,
        });
        const { svg } = await mermaid.render(`${id}-svg-${baseId}-${++counter}`, code);
        if (!cancelled) {
          setSvg(svg);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, dark, baseId, id]);

  if (error) {
    return (
      <div id={id} className="not-prose rounded-md border border-dashed p-3">
        <p className="mb-2 text-xs text-destructive">{t('mermaid.failed')}</p>
        <pre id={`${id}-source`} className="overflow-x-auto font-mono text-xs text-muted-foreground">{code}</pre>
      </div>
    );
  }
  if (!svg) return <div id={id} className="not-prose h-32 animate-pulse rounded-md bg-muted" role="status" aria-label={t('mermaid.rendering')} />;
  return (
    <div
      id={id}
      className="not-prose flex justify-center overflow-x-auto rounded-md border bg-card p-4 [&_svg]:h-auto [&_svg]:max-w-full"
      role="img"
      aria-label={t('mermaid.aria')}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
