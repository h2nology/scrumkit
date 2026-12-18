// What the preview says about each theme. The look itself is in <id>.css, in shadcn/ui's own variables.
export interface ThemeInfo {
  name: string;
  /** The design thinking behind the theme, shown at the top of its preview. */
  thinking: string;
  /** The scheme the preview opens in. */
  scheme: 'light' | 'dark';
}

export const THEMES: Record<string, ThemeInfo> = {
  calm: {
    name: 'Calm Blue (\u9759\u8c27\u84dd)',
    thinking: 'For students under time pressure: low-contrast surfaces, one accent color and quiet motion, so that nothing competes with the question on screen.',
    scheme: 'light',
  },
  warm: {
    name: 'Warm Orange',
    thinking: 'For younger students and first-time users: a serif for headings, round shapes and slightly slower, softer motion make the exam feel less like a test of the software.',
    scheme: 'light',
  },
  dark: {
    name: 'Dark Professional',
    thinking: 'For teachers who manage many exams: dark by default, square corners and fast, short motion, so that a full screen of data stays readable and feels immediate.',
    scheme: 'dark',
  },
};
