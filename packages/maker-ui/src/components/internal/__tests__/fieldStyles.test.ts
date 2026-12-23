import { describe, expect, it } from 'vitest';
import { createMakerTheme } from '../../../theme/createMakerTheme';
import { innerInput } from '../fieldStyles';

const theme = createMakerTheme();
const AUTOFILL = ['&:-webkit-autofill', '&:autofill'] as const;

describe('innerInput', () => {
  it.each(AUTOFILL)('keeps the field frame showing through %s (no browser fill)', (selector) => {
    const style = innerInput(theme)[selector] as Record<string, string>;
    // The browser's autofill fill would sit inside the rounded frame; delay it out of sight.
    expect(style.transition).toMatch(/^background-color 0s \d{6,}s/);
    expect(style.WebkitTextFillColor).toBe('currentColor');
    expect(style.caretColor).toBe('currentColor');
  });

  it('is 16px on a touch screen, so an iPhone does not zoom into the field', () => {
    expect(innerInput(theme)['@media (pointer: coarse)']).toEqual({
      fontSize: 16,
      lineHeight: '24px',
    });
  });
});
