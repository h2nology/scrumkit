import type { ReactNode } from 'react';

// Gherkin keywords in English, Simplified Chinese and Japanese. The non-ASCII keywords are written as
// \u escapes so that the source stays ASCII; longer keywords come first so they win the alternation.
const ZH_BLOCK = '\u529f\u80fd|\u80cc\u666f|\u573a\u666f\u5927\u7eb2|\u573a\u666f|\u5267\u672c\u5927\u7eb2|\u5267\u672c|\u4f8b\u5b50|\u89c4\u5219';
const JA_BLOCK = '\u30d5\u30a3\u30fc\u30c1\u30e3|\u6a5f\u80fd|\u30b7\u30ca\u30ea\u30aa\u30a2\u30a6\u30c8\u30e9\u30a4\u30f3|\u30b7\u30ca\u30ea\u30aa\u30c6\u30f3\u30d7\u30ec\u30fc\u30c8|\u30b7\u30ca\u30ea\u30aa\u30c6\u30f3\u30d7\u30ec|\u30c6\u30f3\u30d7\u30ec|\u30b7\u30ca\u30ea\u30aa|\u30b5\u30f3\u30d7\u30eb|\u30eb\u30fc\u30eb|\u4f8b';
const EN_BLOCK = 'Feature|Background|Scenario Outline|Scenario Template|Scenario|Examples|Rule|Example';
const ZH_STEP = '\u5047\u5982|\u5047\u8bbe|\u5047\u5b9a|\u5f53|\u90a3\u4e48|\u800c\u4e14|\u5e76\u4e14|\u540c\u65f6|\u4f46\u662f';
const JA_STEP = '\u524d\u63d0|\u3082\u3057|\u306a\u3089\u3070|\u304b\u3064|\u3057\u304b\u3057|\u4f46\u3057|\u305f\u3060\u3057';
const EN_STEP = 'Given|When|Then|And|But';
const COLON = '[:\uff1a]';
const BLOCK = new RegExp(`^(\\s*)(${ZH_BLOCK}|${JA_BLOCK}|${EN_BLOCK})(\\s*${COLON})(.*)$`);
const STEP = new RegExp(`^(\\s*)(${ZH_STEP}|${JA_STEP}|${EN_STEP}|\\*)(\\s?)(.*)$`);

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

/** Gherkin with syntax highlighting (English, Chinese and Japanese keywords). */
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
