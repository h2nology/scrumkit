// The shapes of the files in scrum/ (see plugin/schemas). Files can be missing or incomplete, so most fields are optional.
export type StepStatus = 'pending' | 'in_progress' | 'done' | 'skipped';
export type StoryStatus = 'draft' | 'ready' | 'planned' | 'in_progress' | 'done';

export interface BacklogItem {
  id: string;
  /** Set on a setup Story: which part of the project's foundation it lays. */
  key?: string | null;
  title: string;
  summary?: string;
  status: StoryStatus;
  points?: number | null;
  sprint?: number | null;
  persona?: string | null;
  activity?: string | null;
  release?: string | null;
  /** The template the Story started from; it carries no rules. */
  type?: string | null;
  /** What the Story changes; null for a Story refined before this existed (a feature). */
  changes?: string[] | null;
  hasUi?: boolean | null;
  pages?: string[];
  dependsOn?: string[];
  nfr?: string[];
  /** The steps this Story goes through during implementation, in order; null when not planned yet. */
  steps?: string[] | null;
  step?: string | null;
  updatedAt?: string;
}

export interface ApprovalOption {
  id: string;
  label: string;
  artifact?: string;
  description?: string;
}

export interface CloudPayload {
  command?: string;
  /** The directory the command runs in, relative to the project root. */
  cwd?: string;
  env?: string;
  risk?: 'change' | 'high';
  reasons?: string[];
  planFile?: string | null;
  planHash?: string | null;
  cost?: string | null;
  loss?: string | null;
}

export interface Approval {
  id: string;
  type: string;
  title: string;
  summary?: string;
  artifacts?: string[];
  options?: ApprovalOption[];
  status: 'pending' | 'approved' | 'rejected';
  choice?: string | null;
  comment?: string;
  context?: { sprint?: number | null; story?: string | null };
  payload?: CloudPayload & Record<string, unknown>;
  requestedAt?: string;
  decidedAt?: string | null;
  decidedVia?: 'dashboard' | 'chat' | null;
  consumedAt?: string | null;
  acknowledgedAt?: string | null;
}

export interface Report {
  sprint: number;
  goal?: string;
  goalAchieved?: boolean | null;
  stories?: { planned?: number; done?: number; carriedOver?: string[] };
  points?: { planned?: number; done?: number };
  code?: {
    modules?: CodeModule[];
    /** Reports written before `modules` existed: the whole product as one. */
    linesOfCode?: number | null;
    linesAdded?: number | null;
    linesDeleted?: number | null;
    filesChanged?: number | null;
  };
  tests?: {
    unit?: number | null;
    e2e?: number | null;
    unitDensity?: number | null;
    /** Unit-test coverage (%) by kind; null when the tool does not measure that kind. */
    coverage?: Partial<Record<CoverageKind, number | null>>;
    /** Reports written before `coverage` existed. */
    lineCoverage?: number | null;
  };
  codeReview?: { critical?: number; major?: number; minor?: number; unresolved?: number };
  uiReview?: { issues?: number; unresolved?: number };
  acceptanceFailures?: number;
  generatedAt?: string;
}

export interface AcceptanceStory {
  id: string;
  passed: boolean;
  attempts?: number;
  scenarios?: { name: string; status: 'passed' | 'failed' | 'skipped'; error?: string }[];
  /** The checklist items of a Story without Gherkin. */
  criteria?: { item: string; passed: boolean; note?: string }[];
  dod?: { item: string; passed: boolean | null; note?: string }[];
}

export interface Acceptance {
  sprint: number;
  stories?: AcceptanceStory[];
  /** The full regression at the end of the Sprint, on the latest commit of the development branch. */
  final?: { branch: string; commit: string; environment?: string | null; passed: boolean; scenarios?: { total?: number; passed?: number; failed?: number }; note?: string; checkedAt?: string };
  updatedAt?: string;
}

export interface Sprint {
  number: number;
  goal?: string;
  status?: string;
  branch?: string;
  stories?: string[];
  plannedPoints?: number | null;
  velocity?: number | null;
  goalAchieved?: boolean | null;
  /** The date the Sprint is planned to end (YYYY-MM-DD), decided in Sprint Planning. */
  deadline?: string | null;
  startedAt?: string;
  endedAt?: string | null;
  dir: string;
  report: Report | null;
  acceptance: Acceptance | null;
}

export interface ScrumEvent {
  ts?: string | null;
  type?: string;
  message?: string;
  phase?: string;
  sprint?: number | null;
  story?: string | null;
  approval?: string;
  /** Present on step events (story.step, sprint.step). */
  step?: string;
}

export interface Status {
  initialized: boolean;
  projectName?: string;
  phase?: 'refinement' | 'sprint';
  /** The setup Stories (the project's foundation), done or not. */
  setup?: { id: string; key: string; title: string; status: StoryStatus; sprint: number | null; step: string | null }[];
  backlog?: { total: number; draft: number; ready: number; planned: number; inProgress: number; done: number };
  sprint?: {
    number: number;
    goal?: string;
    status?: string;
    branch?: string;
    step?: string | null;
    story?: string | null;
    storyStep?: string | null;
    stories: { id: string; title: string; status: string; points?: number | null; step?: string | null }[];
  } | null;
  velocity?: { sprint: number; velocity: number | null }[];
  /** `setup`: the ready setup Stories, when no Sprint exists yet and Sprint 0 is to be planned. */
  next?: { skill?: string | null; reason?: string; waiting?: string[]; setup?: string[]; alternative?: string | null };
}

export interface StoryMap {
  personas?: { id: string; name: string; description?: string }[];
  /** The happy paths of the product: each is one flow from beginning to end when nothing goes wrong. */
  happyPaths?: { id: string; title: string; description?: string }[];
  /** `happyPath` is the id of the happy path the activity is part of; `happyStory` is the Story of a step that is on it; `follows` says which Story of a step comes after which other one of it. */
  activities?: { id: string; title: string; persona?: string | null; happyPath?: string | null; steps?: { id: string; title: string; description?: string; stories?: string[]; happyStory?: string | null; follows?: Record<string, string> }[] }[];
}

export interface Rule {
  id: string;
  title: string;
  rule: string;
  rationale?: string;
  check: 'script' | 'llm';
  script?: string;
  appliesTo?: string[];
  addedAt?: string;
}

/** The size of one module of the product (frontend, backend, IaC...) in a Sprint report. */
export interface CodeModule {
  name: string;
  kind?: 'frontend' | 'backend' | 'mobile' | 'iac' | 'shared' | 'other';
  paths?: string[];
  linesOfCode?: number | null;
  linesAdded?: number | null;
  linesDeleted?: number | null;
  filesChanged?: number | null;
}

/** The kinds of coverage a report can carry. The threshold applies to every one of them. */
export const COVERAGE_KINDS = ['line', 'branch', 'function', 'statement'] as const;
export type CoverageKind = (typeof COVERAGE_KINDS)[number];

export interface Environment {
  name: string;
  kind: 'dev' | 'staging' | 'prod';
  provider: string;
  accountId?: string | null;
  region?: string | null;
  profile?: string | null;
}

export interface FileEntry {
  path: string;
  size: number;
  mtime: number;
}

export interface Snapshot {
  generatedAt: string;
  project: { root: string; name: string };
  initialized: boolean;
  status: Status | null;
  config: { projectName?: string; language?: string; coverageThreshold?: number; hasUi?: boolean | null; usesCloud?: boolean | null; uiLibrary?: string | null; mainBranch?: string; branches?: { name: string; environment?: string | null }[]; promotion?: 'pull-request' | 'merge' } | null;
  state: { phase?: string; sprint?: number | null; sprintStep?: string | null; story?: string | null; storyStep?: string | null; updatedAt?: string } | null;
  backlog: BacklogItem[];
  storyMap: StoryMap | null;
  sprints: Sprint[];
  approvals: Approval[];
  constitution: { rules?: Rule[] } | null;
  environments: { iac?: string | null; environments?: Environment[] } | null;
  events: ScrumEvent[];
  files: FileEntry[];
  problems: { file: string; code?: string; message: string }[];
}
