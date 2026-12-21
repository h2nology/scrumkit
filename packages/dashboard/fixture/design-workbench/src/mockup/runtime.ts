// What every page of the mockup app shares: which page is open, the state it shows (from the URL), and the
// messages between the app and the copy of itself that the panel shows at a device width.
import { useEffect, useRef } from 'react';
import { matchPath, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PAGES, type PageDef } from './pages';

/**
 * To show a page at a device width, the panel loads the app again in a frame of that width: only a real viewport
 * makes the page's breakpoints apply. The frame is recognised by its name, which stays the same while the user
 * clicks from page to page inside it.
 */
export const FRAME_NAME = 'mockup-device-frame';
export const inDeviceFrame = () => window.name === FRAME_NAME;

export function pageAt(pathname: string): PageDef | undefined {
  return PAGES.find((p) => matchPath(p.path, pathname));
}

/** The state the page shows: `?state=<id>` in the hash, or the page's first state. */
export function usePageState(id: string): string {
  const [params] = useSearchParams();
  const page = PAGES.find((p) => p.id === id);
  const wanted = params.get('state');
  return page?.states.some((s) => s.id === wanted) ? wanted! : (page?.states[0]?.id ?? 'default');
}

type Message = { type: 'mockup:go'; to: string } | { type: 'mockup:at'; to: string };
const isMessage = (d: unknown): d is Message =>
  typeof d === 'object' && d !== null && ((d as Message).type === 'mockup:go' || (d as Message).type === 'mockup:at') && typeof (d as Message).to === 'string';

/** Inside the device frame: follow where the panel goes, and tell it where the user went. */
export function useFrameSide() {
  const location = useLocation();
  const navigate = useNavigate();
  const here = location.pathname + location.search;
  useEffect(() => {
    window.parent.postMessage({ type: 'mockup:at', to: here } satisfies Message, '*');
  }, [here]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source === window.parent && isMessage(e.data) && e.data.type === 'mockup:go') navigate(e.data.to);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [navigate]);
}

/**
 * Outside the device frame: keep this window's URL and the frame's on the same page. The panel only changes this
 * window's URL (so the back button works as usual); the frame is told to follow, and when the user clicks from page
 * to page inside the frame, this window follows it.
 */
export function useSyncWithFrame(frame: () => HTMLIFrameElement | null) {
  const location = useLocation();
  const navigate = useNavigate();
  const here = location.pathname + location.search;
  // Where the frame last said it is.
  const frameAt = useRef<string | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame()?.contentWindow || !isMessage(e.data) || e.data.type !== 'mockup:at') return;
      frameAt.current = e.data.to;
      if (e.data.to !== here) navigate(e.data.to, { replace: true });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frame, here, navigate]);

  useEffect(() => {
    // Before the frame has reported, it is still loading the URL it was created with.
    if (frameAt.current !== null && frameAt.current !== here) frame()?.contentWindow?.postMessage({ type: 'mockup:go', to: here } satisfies Message, '*');
  }, [frame, here]);
}
