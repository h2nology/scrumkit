type Part = string | number | null | undefined;

/**
 * Builds a DOM id from its parts: `domId('backlog', 'item', 'US-001')` is `backlog-item-US-001`.
 * Parts are joined with `-`, empty parts are dropped, and every character outside `[A-Za-z0-9_-]`
 * becomes `-`, so file names, paths and other data always give a valid id. The convention is
 * described under "Element ids" in the README.
 */
export function domId(...parts: Part[]): string {
  const id = parts
    .filter((p) => p != null && p !== '')
    .map((p) => String(p).replace(/[^A-Za-z0-9_-]/g, '-'))
    .join('-');
  return /^[A-Za-z]/.test(id) ? id : `id-${id}`;
}
