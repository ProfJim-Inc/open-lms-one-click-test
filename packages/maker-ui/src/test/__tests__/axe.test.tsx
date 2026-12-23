import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { seriousAxeViolations } from '../axe';

describe('seriousAxeViolations', () => {
  it('passes an accessible button', async () => {
    const { container } = render(<button type="button">Save</button>);
    expect(await seriousAxeViolations(container)).toEqual([]);
  });

  it('flags a button with no accessible name', async () => {
    const { container } = render(<button type="button" />);
    const ids = (await seriousAxeViolations(container)).map((v) => v.id);
    expect(ids).toContain('button-name');
  });
});
