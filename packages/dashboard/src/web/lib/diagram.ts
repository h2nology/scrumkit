// Helpers shared by the diagrams the dashboard lays out itself (cloud deployment diagrams, ER diagrams, pipelines).
import type { ElkNode } from 'elkjs/lib/elk-api';

/** The font of .diagram-canvas in index.css; text is measured with it. */
export const DIAGRAM_FONT = "Helvetica, Arial, 'Hiragino Sans', 'PingFang SC', 'Noto Sans CJK JP', sans-serif";

let ctx: CanvasRenderingContext2D | null | undefined;
export function textWidth(text: string, size: number, weight = 400) {
  if (ctx === undefined) ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx) return [...text].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? size : size * 0.56), 0);
  ctx.font = `${weight} ${size}px ${DIAGRAM_FONT}`;
  return ctx.measureText(text).width;
}

/** Breaks text into lines no wider than max: at spaces for Latin text, anywhere for CJK. */
export function wrap(text: string, size: number, max: number, weight = 400): string[] {
  const tokens = text.match(/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+|\s+/g) ?? [];
  const lines: string[] = [];
  let line = '';
  for (const tok of tokens) {
    const next = line + tok;
    if (line && textWidth(next.trimEnd(), size, weight) > max && !/^\s+$/.test(tok)) {
      lines.push(line.trim());
      line = tok.trimStart();
    } else line = next;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.length ? lines : [''];
}

let elk: Promise<{ layout: (g: ElkNode) => Promise<ElkNode> }> | undefined;
export function loadElk() {
  // The bundled build runs ELK on the main thread; it is loaded only when a diagram is shown.
  elk ??= import('elkjs/lib/elk.bundled.js').then((m) => new m.default());
  return elk;
}
