/** Everything in a cloud diagram sits on this grid, so that icon centres and edges line up exactly. */
export const GRID = 8;

/** Sizes of the drawing, in SVG units (px at 100%). Boxes are multiples of GRID. */
export const M = {
  icon: 48,
  nodeWidth: 112,
  labelSize: 12,
  labelLine: 15,
  noteSize: 11,
  noteLine: 14,
  groupIcon: 28,
  groupHeader: 40,
  groupPad: 24,
  edgeLabelSize: 11,
  edgeLabelHeight: 16,
};

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  w: number;
  h: number;
}

export const snapUp = (v: number) => Math.ceil(v / GRID) * GRID;
