/** Copies with the legacy copy command through an off-screen textarea; false when the browser refuses. */
function legacyCopy(text: string): boolean {
  if (typeof document.execCommand !== 'function') {
    return false;
  }
  const active = document.activeElement as HTMLElement | null;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  Object.assign(area.style, { position: 'fixed', top: '0', left: '-9999px', opacity: '0' });
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } finally {
    area.remove();
    active?.focus();
  }
}

/** Writes text to the clipboard; falls back to the copy command where the Clipboard API is refused (embedded frames). */
export async function writeClipboard(text: string): Promise<void> {
  try {
    if (!navigator.clipboard) {
      throw new Error('Clipboard unavailable');
    }
    await navigator.clipboard.writeText(text);
  } catch (error) {
    if (!legacyCopy(text)) {
      throw error;
    }
  }
}
