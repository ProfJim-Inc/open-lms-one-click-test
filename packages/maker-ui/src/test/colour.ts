/** The computed form of a CSS colour, so tests compare tokens with computed styles. */
export function computedColour(value: string): string {
  const probe = document.createElement('span');
  probe.style.color = value;
  document.body.appendChild(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
}
