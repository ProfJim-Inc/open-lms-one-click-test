let wanted = false;

/** Asks the next state page that appears to take focus, because the page that had it is going. */
export function requestStateFocus(): void {
  wanted = true;
}

/** True once after a request, so only the state page that replaces the old one takes focus. */
export function takeStateFocus(): boolean {
  const take = wanted;
  wanted = false;
  return take;
}
