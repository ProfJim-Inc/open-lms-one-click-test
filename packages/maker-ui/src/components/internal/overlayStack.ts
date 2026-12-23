// Open modal layers, bottom to top; only the top one traps focus and answers Escape.
const layers: string[] = [];

/** Puts a layer on top of the stack. */
export function pushLayer(id: string): void {
  removeLayer(id);
  layers.push(id);
}

/** Takes a layer out of the stack, wherever it sits. */
export function removeLayer(id: string): void {
  const index = layers.indexOf(id);
  if (index >= 0) {
    layers.splice(index, 1);
  }
}

/** True when `id` is the topmost open layer. */
export function isTopLayer(id: string): boolean {
  return layers.length > 0 && layers[layers.length - 1] === id;
}
