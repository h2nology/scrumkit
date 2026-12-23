// The arithmetic behind the diagram canvas: where the drawing is and how far it is zoomed in.

export interface Size {
  w: number;
  h: number;
}
/** The drawing's top left corner in canvas pixels, and its scale. */
export interface View {
  x: number;
  y: number;
  k: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
export const ZOOM_STEP = 1.2;
export const PAD = 20;
/** A drawing is not opened smaller than this, because its text could not be read; "fit" still shows all of it. */
const MIN_INITIAL_ZOOM = 0.5;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Shows the whole drawing in the middle of the canvas. */
export function fitView(canvas: Size, drawing: Size, maxZoom = 1): View {
  const k = clamp(Math.min((canvas.w - 2 * PAD) / drawing.w, (canvas.h - 2 * PAD) / drawing.h), MIN_ZOOM, maxZoom);
  return { k, x: (canvas.w - drawing.w * k) / 2, y: (canvas.h - drawing.h * k) / 2 };
}

/** The view a diagram opens with: all of it, or its top left part when all of it would be too small to read. */
export function initialView(canvas: Size, drawing: Size, maxZoom = 1): View {
  const fit = fitView(canvas, drawing, maxZoom);
  if (fit.k >= MIN_INITIAL_ZOOM) return fit;
  const k = MIN_INITIAL_ZOOM;
  return { k, x: Math.max(PAD, (canvas.w - drawing.w * k) / 2), y: Math.max(PAD, (canvas.h - drawing.h * k) / 2) };
}

/** Zooms to `zoom` while the point `at` of the canvas stays where it is. */
export function zoomAt(view: View, zoom: number, at: { x: number; y: number }): View {
  const k = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const r = k / view.k;
  return { k, x: at.x - (at.x - view.x) * r, y: at.y - (at.y - view.y) * r };
}

/** Moves the drawing, but never so far that nothing of it is left on the canvas. */
export function keepVisible(view: View, canvas: Size, drawing: Size, margin = 40): View {
  return {
    k: view.k,
    x: clamp(view.x, margin - drawing.w * view.k, canvas.w - margin),
    y: clamp(view.y, margin - drawing.h * view.k, canvas.h - margin),
  };
}

/** The height of a canvas on a page: what the drawing needs at the canvas's width, within limits. */
export function canvasHeight(width: number, drawing: Size, max: number): number {
  const k = clamp((width - 2 * PAD) / drawing.w, MIN_INITIAL_ZOOM, 1);
  return Math.round(clamp(drawing.h * k + 2 * PAD, 120, Math.max(120, max)));
}
