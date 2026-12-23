import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import { THEMES } from '../index';
import { LOADING_SCREENS } from '../types';

const FOCUSABLE = 'a[href], button, input, select, textarea, iframe, [tabindex]';
const CASES = LOADING_SCREENS.flatMap((name) => [
  { name, hasCoach: false },
  { name, hasCoach: true },
]);

afterEach(cleanup);

// Any theme added to THEMES has to pass these too.
describe.each(THEMES)('$name, while a page loads', ({ Loading }) => {
  it.each(CASES)('$name (coach: $hasCoach) says so once, and is hidden otherwise', (props) => {
    const { container } = renderInTheme(<Loading screen={props.name} hasCoach={props.hasCoach} />);
    expect(screen.getAllByRole('status').map((each) => each.textContent)).toEqual(['Loading page']);
    expect(screen.queryAllByRole('heading')).toEqual([]);
    expect(screen.queryAllByRole('list')).toEqual([]);
    expect(container.querySelectorAll(FOCUSABLE)).toHaveLength(0);
    expect(container.querySelectorAll('[data-maker-skeleton]').length).toBeGreaterThan(2);
  });
});
