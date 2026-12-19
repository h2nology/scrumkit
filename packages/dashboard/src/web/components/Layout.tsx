import { Activity, AlertTriangle, BarChart3, BookOpenCheck, ChevronRight, Cpu, Inbox, KanbanSquare, Languages, LayoutDashboard, ListOrdered, Monitor, Moon, Palette, Sun, Target, type LucideIcon } from 'lucide-react';
import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { LANGUAGE_NAMES, LOCALES, setLocale, useI18n, type Locale, type MessageKey } from '@/i18n';
import { useStore } from '@/lib/store';
import { setThemeMode, useTheme, type ThemeMode } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { Empty, ErrorNote, Loading } from './bits';
import { Button } from './ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';

const NAV: { key: string; to: string; label: MessageKey; icon: LucideIcon; end?: boolean }[] = [
  { key: 'overview', to: '/', label: 'nav.overview', icon: LayoutDashboard, end: true },
  { key: 'approvals', to: '/approvals', label: 'nav.approvals', icon: Inbox },
  { key: 'product', to: '/product', label: 'nav.product', icon: Target },
  { key: 'backlog', to: '/backlog', label: 'nav.backlog', icon: ListOrdered },
  { key: 'tech', to: '/tech', label: 'nav.tech', icon: Cpu },
  { key: 'design', to: '/design', label: 'nav.design', icon: Palette },
  { key: 'governance', to: '/governance', label: 'nav.governance', icon: BookOpenCheck },
  { key: 'reports', to: '/reports', label: 'nav.reports', icon: BarChart3 },
  { key: 'activity', to: '/activity', label: 'nav.activity', icon: Activity },
];

/** The nav entry a path belongs to. Story pages belong to the Product Backlog, and a Sprint is shown on the Overview. */
function navFor(pathname: string) {
  const byKey = (key: string) => NAV.find((n) => n.key === key)!;
  if (pathname.startsWith('/stories')) return byKey('backlog');
  if (pathname.startsWith('/sprint')) return byKey('overview');
  return NAV.find((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to + '/'))) ?? NAV[0];
}

class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string; fallback: (error: Error) => ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info);
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    return this.state.error ? this.props.fallback(this.state.error) : this.props.children;
  }
}

// The controls are rendered twice (page header on narrow screens, sidebar footer otherwise), so the parent gives the id.
function ThemeToggle({ id }: { id: string }) {
  const { mode } = useTheme();
  const { t } = useI18n();
  const next: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' };
  const label = t(`app.themeMode.${mode}`);
  const Icon = { system: Monitor, light: Sun, dark: Moon }[mode];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button id={id} variant="ghost" size="icon" className="size-8 shrink-0" aria-label={t('app.themeToggle', { mode: label })} onClick={() => setThemeMode(next[mode])}>
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t('app.themeLabel', { mode: label })}</TooltipContent>
    </Tooltip>
  );
}

function LanguageSwitcher({ id }: { id: string }) {
  const { t, locale } = useI18n();
  return (
    <label className="relative flex min-w-0 items-center text-muted-foreground hover:text-foreground">
      <Languages className="pointer-events-none absolute left-2 size-3.5" aria-hidden />
      <select
        id={id}
        aria-label={t('app.language')}
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        className="h-8 min-w-0 cursor-pointer appearance-none rounded-md border border-transparent bg-transparent pl-7 pr-2 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-accent"
      >
        {LOCALES.map((l) => (
          // Each language is listed under its own name, whatever the current language is.
          <option key={l} value={l} lang={l}>
            {LANGUAGE_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Layout() {
  const { snapshot, error, live } = useStore();
  const { dark } = useTheme();
  const { t, tx, errorText } = useI18n();
  const location = useLocation();
  const pending = (snapshot?.approvals ?? []).filter((a) => a.status === 'pending');
  const highRisk = pending.some((a) => a.type === 'cloud-change' && a.payload?.risk === 'high');
  const onApprovals = location.pathname.startsWith('/approvals');
  const name = snapshot?.status?.projectName ?? snapshot?.config?.projectName ?? snapshot?.project.name ?? '';
  const appName = t('app.name');
  const page = t(navFor(location.pathname).label);

  useEffect(() => {
    document.title = t('app.documentTitle', { page, project: name || appName });
  }, [t, page, name, appName]);

  return (
    <TooltipProvider delayDuration={200}>
      <div id="layout-root" className="flex min-h-screen flex-col md:flex-row">
        <aside id="layout-sidebar" className="z-20 flex shrink-0 flex-col border-b bg-sidebar md:sticky md:top-0 md:h-screen md:w-56 md:border-b-0 md:border-r">
          <div id="layout-header" className="flex items-center gap-2.5 px-4 py-3 md:py-4">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <KanbanSquare className="size-4" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <div id="layout-project-name" className="truncate text-sm font-semibold leading-tight">{name || appName}</div>
              <div id="layout-phase" className="truncate text-[11px] text-muted-foreground">{snapshot?.status?.phase ? tx('phase', snapshot.status.phase) : appName}</div>
            </div>
            {/* On narrow screens the sidebar footer is hidden, so the controls live in the header. */}
            <div id="layout-header-controls" className="flex shrink-0 items-center md:hidden">
              <LanguageSwitcher id="layout-header-language" />
              <ThemeToggle id="layout-header-theme" />
            </div>
          </div>
          <nav id="layout-nav" aria-label={t('app.mainNav')} className="flex gap-0.5 overflow-x-auto px-2 pb-2 md:flex-1 md:flex-col md:overflow-x-visible md:overflow-y-auto">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                id={`nav-link-${n.key}`}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors duration-150',
                    isActive || navFor(location.pathname) === n ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                  )
                }
              >
                <n.icon className="size-4 shrink-0" aria-hidden />
                <span className="flex-1 whitespace-nowrap">{t(n.label)}</span>
                {n.to === '/approvals' && pending.length > 0 && (
                  <span
                    id="nav-badge-approvals"
                    className={cn('min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold leading-none', highRisk ? 'bg-destructive text-destructive-foreground' : 'bg-warning text-background')}
                    aria-label={t('app.pendingBanner', { count: pending.length })}
                  >
                    {pending.length}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <div id="layout-sidebar-footer" className="hidden border-t px-3 py-2 md:block">
            <Tooltip>
              <TooltipTrigger asChild>
                <span id="layout-live-status" className="flex items-center gap-2 px-1 py-1 text-xs text-muted-foreground" role="status">
                  <span className={cn('size-2 shrink-0 rounded-full', live ? 'bg-success' : 'bg-warning')} aria-hidden />
                  <span className="truncate">{live ? t('app.live') : t('app.reconnecting')}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent>{live ? t('app.liveHint') : t('app.reconnectingHint')}</TooltipContent>
            </Tooltip>
            <div id="layout-sidebar-controls" className="mt-1 flex items-center justify-between gap-1">
              <LanguageSwitcher id="layout-sidebar-language" />
              <ThemeToggle id="layout-sidebar-theme" />
            </div>
          </div>
        </aside>

        <div id="layout-content" className="flex min-w-0 flex-1 flex-col">
          {pending.length > 0 && !onApprovals && (
            <Link
              id="layout-pending-banner"
              to={`/approvals/${pending[0].id}`}
              className={cn(
                'sticky top-0 z-10 flex items-center gap-2 border-b px-4 py-2 text-sm font-medium md:px-6',
                highRisk ? 'border-destructive/40 bg-danger-soft text-destructive' : 'border-warning/30 bg-warning-soft text-warning',
              )}
            >
              <Inbox className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                {t('app.pendingBanner', { count: pending.length })}
                <span className="ml-2 font-normal opacity-85">
                  {pending.slice(0, 2).map((a) => a.title).join(t('common.listSeparator'))}
                  {pending.length > 2 ? ' …' : ''}
                </span>
              </span>
              <span className="flex shrink-0 items-center whitespace-nowrap">{t('app.review')} <ChevronRight className="size-4" aria-hidden /></span>
            </Link>
          )}
          <main id="layout-main" className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-5 md:px-6">
            {error != null && <div className="mb-4"><ErrorNote id="layout-error" message={errorText(error)} /></div>}
            {!snapshot ? (
              error != null ? null : <Loading id="layout-loading" label={t('app.loading')} />
            ) : !snapshot.initialized ? (
              <Empty id="layout-not-initialized" title={t('app.notInitializedTitle')} hint={t('app.notInitializedHint')} />
            ) : (
              <>
                {snapshot.problems.length > 0 && (
                  <details id="layout-problems" className="mb-4 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-xs text-warning">
                    <summary id="layout-problems-summary" className="cursor-pointer font-medium">{t('app.problemsSummary', { count: snapshot.problems.length })}</summary>
                    <ul id="layout-problems-list" className="mt-2 space-y-1 text-foreground">
                      {snapshot.problems.map((p, i) => {
                        // The kind of problem is localized; the detail (a parser or library message) is shown as written.
                        const kind = tx('problems', p.code, '');
                        return (
                          <li key={i} id={`layout-problem-${i}`} className="break-words">
                            <span className="font-mono">{p.file}</span>
                            {t('common.colon')}
                            {kind && p.message ? `${kind} (${p.message})` : kind || p.message}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
                <ErrorBoundary
                  resetKey={location.pathname + snapshot.generatedAt}
                  fallback={(e) => <Empty id="layout-page-error" icon={AlertTriangle} title={t('app.pageErrorTitle')} hint={t('app.pageErrorHint', { message: e.message })} />}
                >
                  <Outlet />
                </ErrorBoundary>
              </>
            )}
          </main>
        </div>
      </div>
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors closeButton containerAriaLabel={t('app.notifications')} toastOptions={{ closeButtonAriaLabel: t('common.close') }} />
    </TooltipProvider>
  );
}
