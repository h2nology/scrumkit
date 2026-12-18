import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import { setProjectLanguage } from '../i18n';
import type { FileEntry, Snapshot } from './types';

interface Store {
  snapshot: Snapshot | null;
  /** The last failure to load the snapshot. Render it with `errorText` from useI18n(). */
  error: unknown;
  /** Whether the SSE stream is connected (live updates are working). */
  live: boolean;
  refresh: () => Promise<void>;
  fileMap: Map<string, FileEntry>;
}

const Ctx = createContext<Store | null>(null);

export function SnapshotProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [live, setLive] = useState(false);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const s = await api.snapshot();
      if (mine === seq.current) {
        setSnapshot(s);
        setError(null);
        // The project's language applies only until the user picks one in the switcher.
        setProjectLanguage(s.config?.language);
      }
    } catch (e) {
      if (mine === seq.current) setError(e);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const es = new EventSource('/api/stream');
    es.addEventListener('hello', () => {
      setLive(true);
      void refresh();
    });
    es.addEventListener('change', () => void refresh());
    es.onerror = () => setLive(false);
    // Fall back to polling while the SSE stream is disconnected.
    const timer = setInterval(() => {
      if (es.readyState !== EventSource.OPEN) void refresh();
    }, 5000);
    return () => {
      es.close();
      clearInterval(timer);
    };
  }, [refresh]);

  const fileMap = useMemo(() => new Map((snapshot?.files ?? []).map((f) => [f.path, f])), [snapshot]);
  const value = useMemo(() => ({ snapshot, error, live, refresh, fileMap }), [snapshot, error, live, refresh, fileMap]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('SnapshotProvider is missing');
  return s;
}

/** The loaded snapshot. Use only inside Layout. */
export function useSnapshot(): Snapshot {
  const { snapshot } = useStore();
  if (!snapshot) throw new Error('snapshot is not loaded');
  return snapshot;
}

/** The files in scrum/ whose path starts with `prefix`. */
export function useFiles(prefix: string, ext?: string | string[]): FileEntry[] {
  const { snapshot } = useStore();
  return useMemo(() => {
    const exts = ext ? (Array.isArray(ext) ? ext : [ext]) : null;
    return (snapshot?.files ?? []).filter((f) => f.path.startsWith(prefix) && (!exts || exts.some((e) => f.path.toLowerCase().endsWith(e))));
  }, [snapshot, prefix, ext]);
}

interface FileState {
  text: string | null;
  loading: boolean;
  /** Render with `errorText` from useI18n(). */
  error: unknown;
  exists: boolean;
}

const cache = new Map<string, string>();

/** Reads a text file in scrum/. Re-reads automatically when the file changes (its mtime differs). */
export function useFileText(path: string | null | undefined): FileState {
  const { fileMap, snapshot } = useStore();
  const entry = path ? fileMap.get(path) : undefined;
  const key = path && entry ? `${path}@${entry.mtime}:${entry.size}` : null;
  const [state, setState] = useState<{ key: string | null; text: string | null; error: unknown }>({
    key,
    text: key ? (cache.get(key) ?? null) : null,
    error: null,
  });

  useEffect(() => {
    if (!key || !path) return;
    const hit = cache.get(key);
    if (hit !== undefined) {
      setState({ key, text: hit, error: null });
      return;
    }
    let cancelled = false;
    api
      .text(path)
      .then((text) => {
        if (cache.size > 300) cache.clear();
        cache.set(key, text);
        if (!cancelled) setState({ key, text, error: null });
      })
      .catch((e: Error) => {
        if (!cancelled) setState({ key, text: null, error: e });
      });
    return () => {
      cancelled = true;
    };
  }, [key, path]);

  if (!path || !snapshot) return { text: null, loading: false, error: null, exists: false };
  if (!entry) return { text: null, loading: false, error: null, exists: false };
  // Keep showing the previous content until the new version has loaded, to avoid flicker.
  const fresh = state.key === key;
  return { text: state.text, loading: !fresh || (state.text === null && !state.error), error: fresh ? state.error : null, exists: true };
}
