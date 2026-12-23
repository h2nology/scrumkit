import { useCallback, useEffect, useId, useState } from 'react';
import { useI18n } from '@/i18n';
import { DIAGRAM_FONT } from '@/lib/diagram';
import { useTheme } from '@/lib/theme';
import { DiagramCanvas } from './diagram/DiagramCanvas';

let counter = 0;

/** The draw.io colours of index.css, as the hex values Mermaid needs to derive the others from. */
function themeVariables() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(`--${name}`).trim();
  const [text, stroke, canvas] = [v('foreground'), v('diagram-stroke'), v('diagram-canvas')];
  return {
    fontFamily: DIAGRAM_FONT,
    fontSize: '13px',
    background: canvas,
    primaryColor: v('diagram-blue'),
    primaryBorderColor: v('diagram-blue-line'),
    primaryTextColor: text,
    secondaryColor: v('diagram-green'),
    secondaryBorderColor: v('diagram-green-line'),
    secondaryTextColor: text,
    tertiaryColor: v('diagram-gray'),
    tertiaryBorderColor: v('diagram-gray-line'),
    tertiaryTextColor: text,
    noteBkgColor: v('diagram-yellow'),
    noteBorderColor: v('diagram-yellow-line'),
    noteTextColor: text,
    lineColor: stroke,
    textColor: text,
    edgeLabelBackground: canvas,
    clusterBkg: v('diagram-gray'),
    clusterBorder: v('diagram-gray-line'),
  };
}

interface Drawn {
  svg: string;
  /** The id Mermaid gave the SVG; its styles and markers refer to it. */
  svgId: string;
  width: number;
  height: number;
}

/** Renders a Mermaid diagram on the shared canvas. mermaid is large, so it is loaded only when needed. */
export function Mermaid({ id, code }: { id: string; code: string }) {
  const { dark } = useTheme();
  const { t } = useI18n();
  const baseId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          darkMode: dark,
          themeVariables: { darkMode: dark, ...themeVariables() },
          fontFamily: DIAGRAM_FONT,
          suppressErrorRendering: true,
        });
        const svgId = `${id}-svg-${baseId}-${++counter}`;
        const { svg } = await mermaid.render(svgId, code);
        const box = /viewBox="([^"]+)"/.exec(svg)?.[1].split(/[\s,]+/).map(Number);
        if (!cancelled) {
          setDrawn({ svg, svgId, width: box?.[2] || 800, height: box?.[3] || 400 });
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

  const draw = useCallback(
    (prefix: string) => {
      if (!drawn) return null;
      // The copy in the enlarged view needs ids of its own.
      const html = prefix === id ? drawn.svg : drawn.svg.replaceAll(drawn.svgId, `${drawn.svgId}-dialog`);
      return <div className="size-full [&>svg]:block [&>svg]:size-full! [&>svg]:max-w-none!" role="img" aria-label={t('mermaid.aria')} dangerouslySetInnerHTML={{ __html: html }} />;
    },
    [drawn, id, t],
  );

  if (error) {
    return (
      <div id={id} className="not-prose rounded-md border border-dashed p-3">
        <p className="mb-2 text-xs text-destructive">{t('mermaid.failed')}</p>
        <pre id={`${id}-source`} className="overflow-x-auto font-mono text-xs text-muted-foreground">{code}</pre>
      </div>
    );
  }
  if (!drawn) return <div id={id} className="not-prose h-32 animate-pulse rounded-md bg-muted" role="status" aria-label={t('mermaid.rendering')} />;
  return <DiagramCanvas id={id} label={t('mermaid.aria')} className="my-4" width={drawn.width} height={drawn.height}>{draw}</DiagramCanvas>;
}
