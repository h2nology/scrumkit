// The mockup app: every page of the project behind one hash router, with the mockup panel floating over it.
import { Fragment, useCallback, useRef, useState, type ComponentType } from 'react';
import { Link, Navigate, Outlet, createHashRouter, useLocation, type RouteObject } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Toaster } from '@/components/ui/sonner';
import { ENTRY, PAGES } from './pages';
import { Panel, WIDTHS, type WidthId } from './Panel';
import { FRAME_NAME, inDeviceFrame, useFrameSide, useSyncWithFrame } from './runtime';
import { ExamPage, ResultPage, StudentLayout } from './student';
import { ExamNewPage, ExamsPage, ScoresPage, TeacherLayout } from './teacher';

/** Which component draws each page of the route table, and in which layout. */
const SCREENS: Record<string, { layout: 'teacher' | 'student'; Component: ComponentType }> = {
  exams: { layout: 'teacher', Component: ExamsPage },
  'exam-new': { layout: 'teacher', Component: ExamNewPage },
  scores: { layout: 'teacher', Component: ScoresPage },
  exam: { layout: 'student', Component: ExamPage },
  result: { layout: 'student', Component: ResultPage },
};

/** A page starts afresh in each state: switching the state from the panel resets what was typed or opened. */
function Screen({ Component }: { Component: ComponentType }) {
  const { search } = useLocation();
  return <Fragment key={search}><Component /></Fragment>;
}

function FrameSide() {
  useFrameSide();
  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
}

/** The app at a device width: a frame of that width that loads the app again, so the page's breakpoints apply. */
function DeviceFrame({ px }: { px: number }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const location = useLocation();
  // The frame keeps the URL it was created with; after that it is moved with messages (see useSyncWithFrame).
  const [src] = useState(() => `${window.location.pathname}${window.location.search}#${location.pathname}${location.search}`);
  useSyncWithFrame(useCallback(() => ref.current, []));
  return (
    <div className="flex min-h-screen flex-col items-center gap-2 bg-muted p-4">
      <div className="text-xs text-muted-foreground tabular-nums">{px} px</div>
      <iframe ref={ref} name={FRAME_NAME} src={src} title="The app at this width" style={{ width: px }} className="h-[calc(100vh-4rem)] max-w-full rounded-lg border bg-background shadow-lg" />
    </div>
  );
}

function Shell() {
  const [width, setWidth] = useState<WidthId>('full');
  const px = WIDTHS.find((w) => w.id === width)?.px ?? null;
  return (
    <>
      {px === null ? <Outlet /> : <DeviceFrame px={px} />}
      <Panel width={width} onWidth={setWidth} />
      <Toaster />
    </>
  );
}

function NotFound() {
  return (
    <Empty className="min-h-screen">
      <EmptyHeader>
        <EmptyTitle>This page is not in the mockup</EmptyTitle>
        <EmptyDescription>It is not part of any Story yet. Choose a page in the mockup panel.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button asChild variant="outline"><Link to={PAGES.find((p) => p.id === ENTRY)!.route}>Go to the first page</Link></Button></EmptyContent>
    </Empty>
  );
}

const pagesIn = (layout: 'teacher' | 'student'): RouteObject[] =>
  PAGES.filter((p) => SCREENS[p.id]?.layout === layout).map((p) => ({ path: p.path, element: <Screen Component={SCREENS[p.id].Component} /> }));

export const router = createHashRouter([
  {
    element: inDeviceFrame() ? <FrameSide /> : <Shell />,
    children: [
      { index: true, element: <Navigate to={PAGES.find((p) => p.id === ENTRY)!.route} replace /> },
      { element: <TeacherLayout />, children: pagesIn('teacher') },
      { element: <StudentLayout />, children: pagesIn('student') },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

// Every page in the route table must have a screen: fail the build's first render rather than show a blank page.
for (const p of PAGES) if (!SCREENS[p.id]) throw new Error(`The page "${p.id}" in pages.ts has no screen in App.tsx`);
