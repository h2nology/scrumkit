// The student's pages: taking the exam with its countdown (US-003, US-004) and the score afterwards (US-005).
import { CircleAlert, CircleCheck, CircleX, Clock, TriangleAlert, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { usePageState } from './runtime';

const QUESTIONS = [
  { q: 'Which layer of the OSI model is responsible for routing packets between networks?', options: ['Data link layer', 'Network layer', 'Transport layer', 'Session layer'] },
  { q: 'What is the default port of HTTPS?', options: ['80', '443', '8080', '22'] },
  { q: 'A host has the address 192.168.10.37/26. Which of these addresses is in the same subnet, assuming no other routing is configured and the network uses the standard private address ranges?', options: ['192.168.10.12', '192.168.10.63', '192.168.10.64', '192.168.10.100'] },
];

export function StudentLayout() {
  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <span className="font-heading font-semibold">Online Exam</span>
          <span className="truncate text-sm text-muted-foreground">Aiko Sato</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4 pb-28 md:p-8 md:pb-28">
        <Outlet />
      </main>
    </div>
  );
}

export function ExamPage() {
  const state = usePageState('exam');
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Record<number, string>>({ 0: 'Network layer', 1: '443' });
  const [confirming, setConfirming] = useState(state === 'confirm');
  const lastMinute = state === 'last-minute';
  const answered = Object.keys(answers).length;
  const unanswered = QUESTIONS.length - answered;

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:mx-0 md:rounded-lg md:border">
        <div className="min-w-0">
          <h1 className="truncate font-heading text-lg font-semibold">Networking basics: final exam</h1>
          <p className="text-xs text-muted-foreground">{answered} of {QUESTIONS.length} answered</p>
        </div>
        <div
          role="timer"
          aria-label="Time left"
          className={cn('flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-lg tabular-nums transition-colors', lastMinute ? 'bg-destructive/10 text-destructive' : 'bg-muted')}
        >
          <Clock className="size-4" aria-hidden /> {lastMinute ? '00:48' : '24:13'}
        </div>
        <Progress value={(answered / QUESTIONS.length) * 100} className="basis-full" aria-label="Answered" />
      </div>

      {lastMinute && (
        <Alert>
          <TriangleAlert className="text-warning" />
          <AlertTitle>Less than a minute left</AlertTitle>
          <AlertDescription>Your answers are submitted automatically when the time is up. Unanswered questions score zero.</AlertDescription>
        </Alert>
      )}
      {state === 'offline' && (
        <Alert>
          <WifiOff className="text-warning" />
          <AlertTitle>Connection lost</AlertTitle>
          <AlertDescription>Keep answering: your answers are kept on this device and sent as soon as the connection is back. The timer keeps running.</AlertDescription>
        </Alert>
      )}
      {state === 'submit-failed' && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>Your answers were not submitted</AlertTitle>
          <AlertDescription>They are still saved on this device. Try again; if the time runs out first, they are submitted automatically once you are back online.</AlertDescription>
          <AlertAction><Button size="sm" variant="outline" onClick={() => setConfirming(true)}>Try again</Button></AlertAction>
        </Alert>
      )}

      {QUESTIONS.map((item, i) => (
        <Card key={i}>
          <CardHeader>
            <CardDescription>Question {i + 1}</CardDescription>
            <CardTitle className="text-base leading-relaxed font-medium">{item.q}</CardTitle>
          </CardHeader>
          <CardContent>
            <RadioGroup value={answers[i] ?? ''} onValueChange={(v) => setAnswers((a) => ({ ...a, [i]: v }))} aria-label={`Answer to question ${i + 1}`}>
              {item.options.map((o) => (
                <Label key={o} className="flex cursor-pointer items-center gap-3 rounded-md border p-3 font-normal has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5">
                  <RadioGroupItem value={o} /> {o}
                </Label>
              ))}
            </RadioGroup>
          </CardContent>
        </Card>
      ))}

      <div className="fixed inset-x-0 bottom-0 border-t bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm text-muted-foreground">Answers are saved as you go</span>
          <Button size="lg" onClick={() => setConfirming(true)}>Submit</Button>
        </div>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit your answers?</DialogTitle>
            <DialogDescription>
              {unanswered > 0
                ? `${unanswered} question${unanswered > 1 ? 's are' : ' is'} still unanswered and will score zero. You cannot change your answers after submitting.`
                : 'You cannot change your answers after submitting.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Keep answering</Button></DialogClose>
            <Button onClick={() => navigate('/exams/101/result')}>Submit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const RESULTS = {
  passed: { score: 92, marks: [true, true, false] },
  failed: { score: 41, marks: [false, true, false] },
  'auto-submitted': { score: 67, marks: [true, true, null] },
} as const;

export function ResultPage() {
  const state = usePageState('result');
  if (state === 'grading') {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-xl">Networking basics: final exam</CardTitle>
          <CardDescription>Submitted Jan 15, 10:42</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm">Your teacher is still grading this exam. Your score appears here when grading is finished; you do not need to keep this page open.</p>
          <Skeleton className="h-16 w-40" />
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }
  const r = RESULTS[state as keyof typeof RESULTS] ?? RESULTS.passed;
  const passed = r.score >= 60;
  return (
    <div className="space-y-4">
      {state === 'auto-submitted' && (
        <Alert>
          <Clock />
          <AlertTitle>The time ran out</AlertTitle>
          <AlertDescription>Your answers were submitted automatically at 11:00. The question you had not answered scored zero.</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardDescription>Networking basics: final exam</CardDescription>
          <CardTitle className="flex flex-wrap items-baseline gap-3">
            <span className="font-heading text-5xl font-semibold tabular-nums">{r.score}</span>
            <span className="text-muted-foreground">/ 100</span>
            <Badge variant={passed ? 'default' : 'destructive'} className="self-center">{passed ? 'Passed' : 'Not passed'}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{passed ? 'The pass mark is 60. Well done.' : 'The pass mark is 60. Your teacher will tell you about the retake.'}</p>
        </CardContent>
      </Card>
      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">#</TableHead>
              <TableHead>Question</TableHead>
              <TableHead>Result</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {QUESTIONS.map((item, i) => {
              const mark = r.marks[i];
              return (
                <TableRow key={i}>
                  <TableCell className="tabular-nums">{i + 1}</TableCell>
                  <TableCell className="max-w-md whitespace-normal">{item.q}</TableCell>
                  <TableCell>
                    {mark === null ? <span className="text-muted-foreground">Not answered</span>
                      : mark ? <span className="inline-flex items-center gap-1 text-success"><CircleCheck className="size-4" aria-hidden /> Correct</span>
                      : <span className="inline-flex items-center gap-1 text-destructive"><CircleX className="size-4" aria-hidden /> Incorrect</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
