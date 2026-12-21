// The teacher's pages: the list of exams (US-001, US-006), creating an exam (US-001), and the score summary (US-006).
import { CircleAlert, ClipboardList, FileQuestion, Plus, RotateCw, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { usePageState } from './runtime';

const EXAMS = [
  { id: 101, name: 'Networking basics: final exam', questions: 20, minutes: 30, status: 'Open', submitted: '18 / 24' },
  { id: 102, name: 'Introduction to databases: midterm', questions: 15, minutes: 25, status: 'Draft', submitted: '\u2014' },
  { id: 103, name: 'Information security fundamentals for new employees joining the operations department in April (cohort B)', questions: 40, minutes: 60, status: 'Closed', submitted: '31 / 31' },
  { id: 104, name: 'Linux command line: practice quiz', questions: 10, minutes: 15, status: 'Open', submitted: '3 / 24' },
];
const STATUS_VARIANT = { Open: 'default', Draft: 'outline', Closed: 'secondary' } as const;

const SCORES = [
  { name: 'Aiko Sato', submittedAt: 'Jan 15, 10:42', score: 92, status: 'Passed' },
  { name: 'Chen Wei', submittedAt: 'Jan 15, 10:58', score: 58, status: 'Failed' },
  { name: 'Maria Fernanda Lopez Gutierrez', submittedAt: 'Jan 15, 10:31', score: 100, status: 'Passed' },
  { name: 'Tom Becker', submittedAt: 'Jan 15, 11:00', score: 74, status: 'Passed' },
  { name: 'Yuki Tanaka', submittedAt: '\u2014', score: null, status: 'In progress' },
  { name: 'Priya Nair', submittedAt: '\u2014', score: null, status: 'Not started' },
];

export function TeacherLayout() {
  const nav = [
    { to: '/exams', label: 'Exams', icon: ClipboardList },
    { to: '/questions', label: 'Question bank', icon: FileQuestion, disabled: true },
    { to: '/students', label: 'Students', icon: Users, disabled: true },
  ];
  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <aside className="border-b bg-sidebar text-sidebar-foreground md:w-56 md:shrink-0 md:border-r md:border-b-0">
        <div className="px-4 py-3 font-heading text-base font-semibold">Online Exam</div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col">
          {nav.map((n) =>
            n.disabled ? (
              <span key={n.to} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground opacity-60" title="Not in the mockup yet">
                <n.icon className="size-4" aria-hidden /> {n.label}
              </span>
            ) : (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap', isActive ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground' : 'hover:bg-sidebar-accent/60')}>
                <n.icon className="size-4" aria-hidden /> {n.label}
              </NavLink>
            ),
          )}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}

function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export function ExamsPage() {
  const state = usePageState('exams');
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Exams</h1>
          <p className="text-sm text-muted-foreground">Create exams, publish them to your class and follow the scores.</p>
        </div>
        <Button asChild>
          <Link to="/exams/new"><Plus /> New exam</Link>
        </Button>
      </div>

      {state === 'loading' && <TableSkeleton />}
      {state === 'error' && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>The exams could not be loaded</AlertTitle>
          <AlertDescription>Check your connection and try again. Nothing you saved is lost.</AlertDescription>
          <AlertAction><Button size="sm" variant="outline"><RotateCw /> Retry</Button></AlertAction>
        </Alert>
      )}
      {state === 'empty' && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon"><ClipboardList /></EmptyMedia>
            <EmptyTitle>No exams yet</EmptyTitle>
            <EmptyDescription>Create your first exam: give it a name and a time limit, then add questions.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild><Link to="/exams/new"><Plus /> New exam</Link></Button>
          </EmptyContent>
        </Empty>
      )}
      {state === 'default' && (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Exam</TableHead>
                <TableHead className="hidden sm:table-cell">Questions</TableHead>
                <TableHead className="hidden sm:table-cell">Time limit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Submitted</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {EXAMS.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="max-w-72 font-medium whitespace-normal">{e.name}</TableCell>
                  <TableCell className="hidden sm:table-cell">{e.questions}</TableCell>
                  <TableCell className="hidden sm:table-cell">{e.minutes} min</TableCell>
                  <TableCell><Badge variant={STATUS_VARIANT[e.status as keyof typeof STATUS_VARIANT]}>{e.status}</Badge></TableCell>
                  <TableCell className="hidden md:table-cell tabular-nums">{e.submitted}</TableCell>
                  <TableCell className="text-right">
                    {e.status !== 'Draft' && <Button asChild variant="ghost" size="sm"><Link to="/exams/101/scores">Scores</Link></Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

export function ExamNewPage() {
  const state = usePageState('exam-new');
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState(state === 'invalid' ? '0' : '30');
  const [checked, setChecked] = useState(state === 'invalid');
  const nameError = checked && !name.trim() ? 'Enter a name for the exam.' : null;
  const minutesError = checked && !(Number(minutes) > 0) ? 'The time limit must be at least 1 minute.' : checked && Number(minutes) > 600 ? 'The time limit cannot be longer than 600 minutes.' : null;
  const saving = state === 'saving';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setChecked(true);
    if (!name.trim() || !(Number(minutes) > 0) || Number(minutes) > 600) return;
    toast.success('Exam created', { description: `"${name.trim()}" is saved as a draft.` });
    navigate('/exams');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/exams">Exams</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>New exam</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {state === 'save-failed' && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>The exam was not saved</AlertTitle>
          <AlertDescription>The server did not respond. Your input is still here; try again in a moment.</AlertDescription>
        </Alert>
      )}
      <Card>
        <form onSubmit={submit} noValidate>
          <CardHeader>
            <CardTitle className="font-heading text-xl">New exam</CardTitle>
            <CardDescription>You can add questions after the exam is created. It stays a draft until you publish it.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <FieldGroup>
              <Field data-invalid={!!nameError || undefined}>
                <FieldLabel htmlFor="exam-name">Exam name</FieldLabel>
                <Input id="exam-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Networking basics: final exam" aria-invalid={!!nameError} disabled={saving} />
                {nameError && <FieldError>{nameError}</FieldError>}
              </Field>
              <Field data-invalid={!!minutesError || undefined}>
                <FieldLabel htmlFor="exam-minutes">Time limit (minutes)</FieldLabel>
                <Input id="exam-minutes" type="number" inputMode="numeric" min={1} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-32" aria-invalid={!!minutesError} disabled={saving} />
                {minutesError ? <FieldError>{minutesError}</FieldError> : <FieldDescription>Between 1 and 600 minutes. Answers are submitted automatically when time is up.</FieldDescription>}
              </Field>
              <Field>
                <FieldLabel htmlFor="exam-notes">Instructions for students (optional)</FieldLabel>
                <Textarea id="exam-notes" placeholder="Calculators are not allowed. Read each question carefully." disabled={saving} />
              </Field>
              <Field orientation="horizontal">
                <Switch id="exam-shuffle" defaultChecked disabled={saving} />
                <FieldLabel htmlFor="exam-shuffle">Show the questions in a different order to each student</FieldLabel>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="mt-6 justify-end gap-2 border-t pt-6">
            <Button asChild variant="ghost"><Link to="/exams">Cancel</Link></Button>
            <Button type="submit" disabled={saving}>{saving ? <><Spinner /> Saving…</> : 'Create exam'}</Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

export function ScoresPage() {
  const state = usePageState('scores');
  const submitted = state === 'empty' ? [] : SCORES.filter((s) => s.score !== null);
  const average = submitted.length ? Math.round(submitted.reduce((n, s) => n + (s.score ?? 0), 0) / submitted.length) : null;
  const passed = submitted.filter((s) => s.status === 'Passed').length;
  const stats = [
    { label: 'Submitted', value: `${submitted.length} / 24`, progress: (submitted.length / 24) * 100 },
    { label: 'Average score', value: average === null ? '\u2014' : `${average} / 100` },
    { label: 'Pass rate', value: submitted.length ? `${Math.round((passed / submitted.length) * 100)}%` : '\u2014' },
  ];
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink asChild><Link to="/exams">Exams</Link></BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Networking basics: final exam</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div>
        <h1 className="font-heading text-2xl font-semibold">Scores</h1>
        <p className="text-sm text-muted-foreground">Open until Jan 15, 11:00. The pass mark is 60.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label} className="gap-2 py-4">
            <CardHeader className="px-4"><CardDescription>{s.label}</CardDescription></CardHeader>
            <CardContent className="space-y-2 px-4">
              {state === 'loading' ? <Skeleton className="h-8 w-24" /> : <div className="text-2xl font-semibold tabular-nums">{s.value}</div>}
              {s.progress !== undefined && state !== 'loading' && <Progress value={s.progress} aria-label="Submitted" />}
            </CardContent>
          </Card>
        ))}
      </div>
      {state === 'loading' && <TableSkeleton rows={6} />}
      {state === 'empty' && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Users /></EmptyMedia>
            <EmptyTitle>No one has submitted yet</EmptyTitle>
            <EmptyDescription>Scores appear here as soon as students submit. The exam is open until Jan 15, 11:00.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {state === 'default' && (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead className="hidden sm:table-cell">Submitted at</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SCORES.map((s) => (
                <TableRow key={s.name}>
                  <TableCell className="max-w-56 font-medium whitespace-normal">{s.name}</TableCell>
                  <TableCell className="hidden sm:table-cell tabular-nums">{s.submittedAt}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.score ?? '\u2014'}</TableCell>
                  <TableCell>
                    <span className={cn('text-sm', s.status === 'Passed' && 'text-success', s.status === 'Failed' && 'text-destructive', s.status === 'In progress' && 'text-warning', s.status === 'Not started' && 'text-muted-foreground')}>{s.status}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
