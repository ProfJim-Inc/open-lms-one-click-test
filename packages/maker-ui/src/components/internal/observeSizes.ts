/** Calls `onChange` when the box or one of its items changes size; nothing without ResizeObserver. */
export function observeSizes(box: HTMLElement, onChange: () => void): () => void {
  if (typeof ResizeObserver === 'undefined') {
    return () => undefined;
  }
  const observer = new ResizeObserver(onChange);
  for (const node of [box, ...box.children]) {
    observer.observe(node);
  }
  return () => observer.disconnect();
}
