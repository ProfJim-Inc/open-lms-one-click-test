import { createMakerTheme } from '@open-lms/maker-ui';
import { describe, expect, it } from 'vitest';
import { MIN_TOUCH_TARGET, phoneTall } from '../touch';

describe('a control on a phone', () => {
  const theme = createMakerTheme();

  it('is drawn at the design system’s large height, on a phone-wide screen only', () => {
    expect(phoneTall(theme)).toEqual({
      [theme.breakpoints.down('sm')]: { height: theme.maker.controlHeight.lg },
    });
  });

  it('is then as tall as a finger needs', () => {
    expect(theme.maker.controlHeight.lg).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });
});
