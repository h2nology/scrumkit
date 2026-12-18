import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RedocStandalone } from 'redoc';

/** Below this width the three panels (menu, docs, samples) do not fit: the docs are stacked instead. */
const THREE_PANEL_MIN_WIDTH = 1000;

/**
 * An OpenAPI document rendered by Redoc. Loaded lazily (see Artifact.tsx): Redoc is large.
 *
 * Redoc uses the dashboard's router: the operation, tag and schema pages are URLs under `basePath`
 * (for example /tech/api/exams/paths/~1exams/get), so the route that shows the docs must accept the rest of the path.
 * Without a basePath, the path the page had when the docs were first shown is used.
 * Telemetry is off, and the page's Content-Security-Policy keeps Redoc from loading its logo from a CDN.
 */
export default function ApiDocs({ id, source, basePath }: { id: string; source: string; basePath?: string }) {
  const { pathname } = useLocation();
  const [base] = useState(() => basePath ?? pathname);
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<'stacked' | 'three-panel' | null>(null);

  // The layout is chosen once, from the width available when the docs are first shown: changing it rebuilds the docs.
  useLayoutEffect(() => {
    setLayout((ref.current?.clientWidth ?? 0) < THREE_PANEL_MIN_WIDTH ? 'stacked' : 'three-panel');
  }, []);

  return (
    <div id={id} ref={ref} className="not-prose" data-layout={layout ?? undefined}>
      {layout && <RedocStandalone spec={source} basePath={base} options={{ disableTelemetry: true, layout: layout as never }} />}
    </div>
  );
}
