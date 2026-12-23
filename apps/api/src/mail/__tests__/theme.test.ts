import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contrast, READABLE } from '../colour.js';
import { MAIL_FONT, MAIL_THEME, MAIL_THEME_TOKENS } from '../theme.js';

const TOKENS = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL(
        '../../../../../packages/maker-ui/src/theme/tokens/maker-tokens.json',
        import.meta.url,
      ),
    ),
    'utf8',
  ),
) as Record<string, Record<string, string>>;

const token = (path: string): string => {
  const [group, name] = path.split('.');
  return TOKENS[group][name];
};

describe('the default look of a mail', () => {
  it.each(Object.entries(MAIL_THEME_TOKENS))('takes %s from the token %s', (name, path) => {
    expect(MAIL_THEME[name as keyof typeof MAIL_THEME]).toBe(token(path));
  });

  it.each([
    ['text on the page', MAIL_THEME.ink, MAIL_THEME.page],
    ['helper text on the page', MAIL_THEME.muted, MAIL_THEME.page],
    ['the organisation name on the page', MAIL_THEME.primary, MAIL_THEME.page],
    ['text on the dark page', MAIL_THEME.darkInk, MAIL_THEME.darkPage],
    ['helper text on the dark page', MAIL_THEME.darkMuted, MAIL_THEME.darkPage],
  ])('keeps %s readable', (_what, text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(READABLE);
  });

  it('names fonts a mail program has, and loads none', () => {
    expect(MAIL_FONT).toBe('Inter, Arial, Helvetica, sans-serif');
  });
});
