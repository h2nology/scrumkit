// The route table of the mockup app: every page, the Stories that added or changed it, its states, and where it leads.
// The app builds its routes from it, and scripts/build-mockup.mjs writes it out as pages.json for the dashboard,
// so the two cannot drift apart. Plain data only: the build script imports this file with Node.

export interface PageState {
  id: string;
  label: string;
}

export interface PageDef {
  id: string;
  title: string;
  /** The router's path pattern. */
  path: string;
  /** A concrete route that opens the page: `path` with example values for its parameters. */
  route: string;
  stories: string[];
  /** The first is the default. */
  states: PageState[];
  links: { to: string; trigger: string }[];
}

export const ENTRY = 'exams';

export const PAGES: PageDef[] = [
  {
    id: 'exams',
    title: 'Exams (teacher)',
    path: '/exams',
    route: '/exams',
    stories: ['US-001', 'US-006'],
    states: [
      { id: 'default', label: 'Several exams' },
      { id: 'loading', label: 'Loading' },
      { id: 'empty', label: 'No exams yet' },
      { id: 'error', label: 'Failed to load' },
    ],
    links: [
      { to: 'exam-new', trigger: 'Click "New exam"' },
      { to: 'scores', trigger: 'Click "Scores" on an exam' },
    ],
  },
  {
    id: 'exam-new',
    title: 'Create an exam',
    path: '/exams/new',
    route: '/exams/new',
    stories: ['US-001'],
    states: [
      { id: 'default', label: 'Empty form' },
      { id: 'invalid', label: 'Validation errors' },
      { id: 'saving', label: 'Saving' },
      { id: 'save-failed', label: 'Save failed' },
    ],
    links: [
      { to: 'exams', trigger: 'Click "Create exam" (after it is saved), or "Cancel"' },
    ],
  },
  {
    id: 'exam',
    title: 'Take the exam (student)',
    path: '/exams/:examId/take',
    route: '/exams/101/take',
    stories: ['US-003', 'US-004'],
    states: [
      { id: 'answering', label: 'Answering' },
      { id: 'last-minute', label: 'Last minute' },
      { id: 'offline', label: 'Connection lost' },
      { id: 'confirm', label: 'Confirm submission' },
      { id: 'submit-failed', label: 'Submission failed' },
    ],
    links: [
      { to: 'result', trigger: 'Click "Submit" and confirm, or the time runs out' },
    ],
  },
  {
    id: 'result',
    title: 'My score (student)',
    path: '/exams/:examId/result',
    route: '/exams/101/result',
    stories: ['US-005'],
    states: [
      { id: 'passed', label: 'Passed' },
      { id: 'failed', label: 'Failed' },
      { id: 'auto-submitted', label: 'Submitted when time ran out' },
      { id: 'grading', label: 'Still being graded' },
    ],
    links: [],
  },
  {
    id: 'scores',
    title: 'Score summary (teacher)',
    path: '/exams/:examId/scores',
    route: '/exams/101/scores',
    stories: ['US-006'],
    states: [
      { id: 'default', label: 'Class in progress' },
      { id: 'loading', label: 'Loading' },
      { id: 'empty', label: 'No submissions yet' },
    ],
    links: [
      { to: 'exams', trigger: 'Click "Exams" in the breadcrumb' },
    ],
  },
];
