import type { ReactNode } from 'react';

// Gherkin keywords. Feature files always use the English keywords (the text after them can be in any
// language), so only those are highlighted; longer keywords come first so they win the alternation.
const BLOCK = /^(\s*)(Feature|Background|Scenario Outline|Scenario Template|Scenario|Examples|Rule|Example)(\s*:)(.*)$/;
const STEP = /^(\s*)(Given|When|Then|And|But|\*)(\s?)(.*)$/;

function inline(text: string): ReactNode[] {
  // Quoted strings and <parameters>
  return text.split(/("[^"]*"|<[^>]+>)/g).map((part, i) => {
    if (/^".*"$/.test(part)) return <span key={i} className="text-success">{part}</span>;
    if (/^<.*>$/.test(part)) return <span key={i} className="text-warning">{part}</span>;
    return part;
  });
}

function line(text: string): ReactNode {
  const t = text.trim();
  if (t.startsWith('#')) return <span className="text-muted-foreground italic">{text}</span>;
  if (t.startsWith('@')) return <span className="text-info">{text}</span>;
  if (t.startsWith('|')) {
    return text.split(/(\|)/g).map((p, i) => (p === '|' ? <span key={i} className="text-muted-foreground/60">|</span> : <span key={i}>{p}</span>));
  }
  let m = BLOCK.exec(text);
  if (m) {
    return (
      <>
        {m[1]}
        <span className="font-semibold text-primary">{m[2]}{m[3]}</span>
        <span className="font-semibold">{m[4]}</span>
      </>
    );
  }
  m = STEP.exec(text);
  if (m) {
    return (
      <>
        {m[1]}
        <span className="font-medium text-info">{m[2]}</span>
        {m[3]}
        {inline(m[4])}
      </>
    );
  }
  return text;
}

/** Gherkin with syntax highlighting (English keywords). */
export function Gherkin({ id, source }: { id: string; source: string }) {
  const lines = source.replace(/\n$/, '').split('\n');
  return (
    <pre id={id} className="overflow-x-auto rounded-md border bg-muted/50 py-3 font-mono text-[12.5px] leading-6">
      <code>
        {lines.map((l, i) => (
          <div key={i} id={`${id}-line-${i + 1}`} className="flex px-3 hover:bg-muted">
            <span className="mr-3 w-6 shrink-0 select-none text-right text-muted-foreground/60">{i + 1}</span>
            <span className="whitespace-pre">{line(l)}</span>
          </div>
        ))}
      </code>
    </pre>
  );
}
