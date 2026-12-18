// The preview of a theme: one page, rendered with every theme, that shows each kind of element of the checklist in
// the ui-design skill. Everything on it is a shadcn/ui component used through its props; only the theme file differs.
import { CircleAlert, CircleCheck, Clock, FileQuestion, Info, MoreHorizontal, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { ThemeInfo } from './themes';

const COLORS = [
  ['primary', 'Primary'], ['background', 'Background'], ['card', 'Surface'], ['secondary', 'Secondary'], ['accent', 'Accent'], ['border', 'Border'],
  ['foreground', 'Text'], ['muted-foreground', 'Muted text'], ['success', 'Success'], ['warning', 'Warning'], ['destructive', 'Error'], ['info', 'Info'],
];
const MOTION = [
  ['duration-fast', 'Hover, press, focus, tooltips, menus'],
  ['duration-base', 'Switches, tabs, accordions, notifications'],
  ['duration-slow', 'Dialogs, page transitions, progress'],
  ['ease-enter', 'Elements that enter or change'],
  ['ease-exit', 'Elements that leave'],
];
const STUDENTS = [
  { name: 'Aiko Sato', at: 'Jan 15, 10:42', score: '92 / 100', status: 'Passed', cls: 'text-success' },
  { name: 'Chen Wei', at: 'Jan 15, 10:58', score: '58 / 100', status: 'Failed', cls: 'text-destructive' },
  { name: 'Maria Lopez', at: '\u2014', score: '\u2014', status: 'In progress', cls: 'text-warning' },
  { name: 'Tom Becker', at: '\u2014', score: '\u2014', status: 'Not started', cls: '' },
];
const QUESTIONS = ['Which of these is a prime number?', 'What is the default port of HTTP?', 'What is the derivative of x squared?'];
const NAV = ['Exams', 'Question bank', 'Results', 'Students'];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="space-y-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function App({ theme }: { theme: ThemeInfo }) {
  const [dark, setDark] = useState(theme.scheme === 'dark');
  const [submitting, setSubmitting] = useState(false);
  const [question, setQuestion] = useState(3);
  const [tokens, setTokens] = useState<Record<string, string>>({});

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  // The values of the motion table are read from the theme, so the table cannot drift from it.
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    setTokens(Object.fromEntries([...MOTION.map(([t]) => t), 'radius'].map((t) => [t, style.getPropertyValue(`--${t}`).trim()])));
  }, []);

  const submit = () => {
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      toast.success('Answers submitted');
    }, 1500);
  };

  return (
    <TooltipProvider>
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-4 border-b bg-card px-6 py-3">
        <b>Online Exam</b>
        <nav aria-label="Main" className="flex flex-1 flex-wrap gap-1">
          {NAV.map((n, i) => (
            <Button key={n} variant={i === 0 ? 'secondary' : 'ghost'} size="sm" aria-current={i === 0 ? 'page' : undefined}>{n}</Button>
          ))}
        </nav>
        <Label htmlFor="scheme" className="text-xs text-muted-foreground">Dark</Label>
        <Switch id="scheme" checked={dark} onCheckedChange={setDark} />
        <Avatar><AvatarFallback>MT</AvatarFallback></Avatar>
      </header>

      <main className="mx-auto grid max-w-5xl gap-10 p-6">
        <section id="intro" className="page-enter space-y-2">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem><BreadcrumbLink href="#">Exams</BreadcrumbLink></BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem><BreadcrumbLink href="#">Mathematics</BreadcrumbLink></BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem><BreadcrumbPage>Final exam</BreadcrumbPage></BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-3xl font-bold">{theme.name}</h1>
          <p className="max-w-[70ch] text-muted-foreground">{theme.thinking}</p>
          <p className="text-xs text-muted-foreground">Built with shadcn/ui components. The theme is one file of its CSS variables.</p>
        </section>

        <Section id="colors" title="Colors">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-4">
            {COLORS.map(([token, label]) => (
              <div key={token}>
                <div className="h-11 rounded-lg border" style={{ background: `var(--${token})` }} />
                <div className="mt-1.5 text-sm font-medium">{label}</div>
                <code className="text-xs text-muted-foreground">--{token}</code>
              </div>
            ))}
          </div>
        </Section>

        <Section id="type" title="Typography">
          <Card>
            <CardContent className="space-y-2">
              <h1 className="text-3xl font-bold">Heading 1 &middot; Final exam results</h1>
              <h2 className="text-xl font-semibold">Heading 2 &middot; Section A: single choice</h2>
              <h3 className="text-base font-semibold">Heading 3 &middot; Question 3 of 20</h3>
              <p>Body &middot; Read each question carefully. Your answers are saved as you go, and the exam is submitted automatically when the time is up.</p>
              <p className="flex flex-wrap items-center gap-4">
                <small className="text-muted-foreground">Small &middot; Last saved 12 seconds ago</small>
                <code className="font-mono text-xs">Mono &middot; EXAM-2027-014</code>
                <Button variant="link" className="h-auto p-0">Link &middot; exam rules</Button>
              </p>
            </CardContent>
          </Card>
        </Section>

        <Section id="shape" title="Spacing, radius and shadow">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader><CardTitle>Spacing scale</CardTitle><CardDescription>Tailwind&rsquo;s scale, 4px per step</CardDescription></CardHeader>
              <CardContent className="space-y-1.5">
                {[1, 2, 3, 4, 6, 8].map((n) => (
                  <div key={n} className="flex items-center gap-3"><code className="w-10 text-xs text-muted-foreground">{n * 4}px</code><div className="h-3 rounded-sm bg-primary/80" style={{ width: n * 4 }} /></div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Radius {tokens.radius}</CardTitle><CardDescription>Cards, inputs and buttons derive their radius from one value.</CardDescription></CardHeader>
            </Card>
            <Card className="shadow-lg transition-transform hover:-translate-y-0.5">
              <CardHeader><CardTitle>Raised surface</CardTitle><CardDescription>Dialogs and menus sit above the page. Hover to see it lift.</CardDescription></CardHeader>
            </Card>
          </div>
        </Section>

        <Section id="buttons" title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Start exam</Button>
            <Button variant="secondary">Save draft</Button>
            <Button variant="outline">Preview</Button>
            <Button variant="ghost">Skip</Button>
            <Button variant="destructive">Delete exam</Button>
            <Button disabled>Disabled</Button>
            <Button id="submit" disabled={submitting} onClick={submit}>{submitting && <Spinner />}{submitting ? 'Submitting' : 'Submit answers'}</Button>
            <Tooltip>
              <TooltipTrigger asChild><Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button></TooltipTrigger>
              <TooltipContent>More actions</TooltipContent>
            </Tooltip>
          </div>
        </Section>

        <Section id="forms" title="Forms">
          <div className="grid gap-4 md:grid-cols-2">
            <Card><CardContent>
              <FieldGroup>
                <Field><FieldLabel htmlFor="name">Exam name</FieldLabel><Input id="name" defaultValue="Mathematics final exam" /></Field>
                <Field data-invalid>
                  <FieldLabel htmlFor="duration">Duration (minutes)</FieldLabel>
                  <Input id="duration" defaultValue="0" aria-invalid />
                  <FieldError>The duration must be greater than 0.</FieldError>
                </Field>
                <Field>
                  <FieldLabel htmlFor="subject">Subject</FieldLabel>
                  <Select defaultValue="math">
                    <SelectTrigger id="subject"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="math">Mathematics</SelectItem><SelectItem value="physics">Physics</SelectItem><SelectItem value="history">History</SelectItem></SelectContent>
                  </Select>
                </Field>
                <Field><FieldLabel htmlFor="opens">Opens on</FieldLabel><Input id="opens" type="date" defaultValue="2027-01-15" /></Field>
              </FieldGroup>
            </CardContent></Card>
            <Card><CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="notes">Instructions for students</FieldLabel>
                  <Textarea id="notes" rows={3} defaultValue="Calculators are not allowed." />
                  <FieldDescription>Shown on the first page of the exam.</FieldDescription>
                </Field>
                <div className="flex items-center gap-2"><Checkbox id="shuffle" defaultChecked /><Label htmlFor="shuffle">Shuffle the order of the questions</Label></div>
                <RadioGroup defaultValue="now">
                  <div className="flex items-center gap-2"><RadioGroupItem id="now" value="now" /><Label htmlFor="now">Show the score right after submitting</Label></div>
                  <div className="flex items-center gap-2"><RadioGroupItem id="later" value="later" /><Label htmlFor="later">Show the score after the teacher reviews</Label></div>
                </RadioGroup>
                <div className="flex items-center gap-2"><Switch id="late" defaultChecked /><Label htmlFor="late">Allow late submission</Label></div>
              </FieldGroup>
            </CardContent></Card>
          </div>
        </Section>

        <Section id="data" title="Table, badges and pagination">
          <Card className="py-0"><CardContent className="px-0">
            <Table>
              <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Submitted</TableHead><TableHead>Score</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
              <TableBody>
                {STUDENTS.map((s) => (
                  <TableRow key={s.name}><TableCell>{s.name}</TableCell><TableCell>{s.at}</TableCell><TableCell>{s.score}</TableCell><TableCell><Badge variant="outline" className={s.cls}>{s.status}</Badge></TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent></Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2"><Badge>Default</Badge><Badge variant="secondary">Secondary</Badge><Badge variant="outline">Outline</Badge><Badge variant="destructive">Destructive</Badge></div>
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                <PaginationItem><PaginationPrevious href="#" /></PaginationItem>
                <PaginationItem><PaginationLink href="#" isActive>1</PaginationLink></PaginationItem>
                <PaginationItem><PaginationLink href="#">2</PaginationLink></PaginationItem>
                <PaginationItem><PaginationLink href="#">3</PaginationLink></PaginationItem>
                <PaginationItem><PaginationNext href="#" /></PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </Section>

        <Section id="navigation" title="Tabs, menu and accordion">
          <div className="grid gap-4 md:grid-cols-3">
            <Card><CardContent>
              <Tabs defaultValue="questions">
                <TabsList><TabsTrigger value="questions">Questions</TabsTrigger><TabsTrigger value="settings">Settings</TabsTrigger><TabsTrigger value="history">History</TabsTrigger></TabsList>
                <TabsContent value="questions" className="page-enter">20 questions, 100 points in total.</TabsContent>
                <TabsContent value="settings" className="page-enter">30 minutes, questions are shuffled.</TabsContent>
                <TabsContent value="history" className="page-enter">Last edited by Mei Tanaka on Jan 12.</TabsContent>
              </Tabs>
            </CardContent></Card>
            <Card><CardContent className="space-y-3">
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button id="menu" variant="outline">Actions</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuLabel>Final exam</DropdownMenuLabel>
                  <DropdownMenuItem>Duplicate exam</DropdownMenuItem>
                  <DropdownMenuItem>Export results</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive">Archive</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <p className="text-sm text-muted-foreground">Open the menu to see how it enters and leaves.</p>
            </CardContent></Card>
            <Accordion type="single" collapsible defaultValue="who">
              <AccordionItem value="who"><AccordionTrigger>Who can take this exam?</AccordionTrigger><AccordionContent>Students enrolled in Mathematics, between the opening and closing dates.</AccordionContent></AccordionItem>
              <AccordionItem value="time"><AccordionTrigger>What happens when time is up?</AccordionTrigger><AccordionContent>The answers saved so far are submitted automatically.</AccordionContent></AccordionItem>
            </Accordion>
          </div>
        </Section>

        <Section id="feedback" title="Feedback">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2">
              <Alert><CircleCheck className="text-success" /><AlertTitle>Saved</AlertTitle><AlertDescription>Your answers are stored.</AlertDescription></Alert>
              <Alert><Info className="text-info" /><AlertTitle>Note</AlertTitle><AlertDescription>The exam closes at 12:00.</AlertDescription></Alert>
              <Alert><TriangleAlert className="text-warning" /><AlertTitle>5 minutes left</AlertTitle><AlertDescription>Check your answers.</AlertDescription></Alert>
              <Alert variant="destructive"><CircleAlert /><AlertTitle>Connection lost</AlertTitle><AlertDescription>Trying again&hellip;</AlertDescription></Alert>
            </div>
            <Card><CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button id="toast" variant="outline" onClick={() => toast('Answer saved', { description: 'Question 3 of 20' })}>Show a notification</Button>
                <Dialog>
                  <DialogTrigger asChild><Button id="open-dialog" variant="outline">Open a dialog</Button></DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Submit the exam?</DialogTitle><DialogDescription>You answered 18 of 20 questions. You cannot change your answers after submitting.</DialogDescription></DialogHeader>
                    <DialogFooter>
                      <DialogClose asChild><Button variant="outline">Keep working</Button></DialogClose>
                      <DialogClose asChild><Button onClick={() => toast.success('Exam submitted')}>Submit</Button></DialogClose>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
                <Button id="next" variant="outline" onClick={() => setQuestion((n) => (n >= 20 ? 1 : n + 1))}>Go to the next question</Button>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock className="size-3.5" /> Question <span id="question-number">{question}</span> of 20</div>
                <Progress value={question * 5} className="[&>[data-slot=progress-indicator]]:duration-(--duration-slow)" />
              </div>
              {/* The key makes React mount a new element, so the page transition plays for every question. */}
              <p key={question} id="question" className="page-enter font-medium">{question}. {QUESTIONS[question % QUESTIONS.length]}</p>
            </CardContent></Card>
          </div>
        </Section>

        <Section id="states" title="States">
          <div className="grid gap-4 md:grid-cols-3">
            <Card><CardHeader><CardTitle>Loading</CardTitle></CardHeader><CardContent className="space-y-2.5"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" /></CardContent></Card>
            <Empty className="border border-dashed">
              <EmptyHeader><EmptyMedia variant="icon"><FileQuestion /></EmptyMedia><EmptyTitle>No exams yet</EmptyTitle><EmptyDescription>Create the first exam to see it here.</EmptyDescription></EmptyHeader>
              <EmptyContent><Button>Create an exam</Button></EmptyContent>
            </Empty>
            <Card><CardHeader><CardTitle>Something went wrong</CardTitle><CardDescription>The results could not be loaded.</CardDescription></CardHeader><CardContent><Button variant="outline">Try again</Button></CardContent></Card>
          </div>
        </Section>

        <Section id="motion" title="Motion">
          <Card className="py-0"><CardContent className="px-0">
            <Table>
              <TableHeader><TableRow><TableHead>Token</TableHead><TableHead>Value</TableHead><TableHead>Used for</TableHead></TableRow></TableHeader>
              <TableBody>
                {MOTION.map(([token, use]) => (
                  <TableRow key={token}><TableCell><code className="font-mono text-xs">--{token}</code></TableCell><TableCell>{tokens[token]}</TableCell><TableCell>{use}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent></Card>
          <p className="text-sm text-muted-foreground">Every animation can be tried in this page. With &ldquo;reduce motion&rdquo; set in the system, they are all switched off.</p>
        </Section>
      </main>
      <Toaster theme={dark ? 'dark' : 'light'} />
    </TooltipProvider>
  );
}
