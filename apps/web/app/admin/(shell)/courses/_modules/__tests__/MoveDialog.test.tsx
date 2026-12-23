import { cleanup, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anItem, moduleId } from '../../../../../../test/modules';
import { renderInTheme } from '../../../../../../test/render';
import { draftOf } from '../draft';
import { MoveDialog } from '../MoveDialog';

/** Opens it for the one item of the first of so many modules. */
function showAmong(count: number): void {
  const modules = Array.from({ length: count }, (_unused, at) => ({
    id: moduleId(at + 1),
    title: `Part ${at + 1}`,
    items: at === 0 ? [anItem(1, 'Welcome')] : [],
  }));
  const draft = draftOf({ modules });
  const [module] = draft;
  const [item] = module?.items ?? [];
  if (!module || !item) {
    throw new Error('There is no item to move.');
  }
  renderInTheme(
    <MoveDialog
      draft={draft}
      module={module}
      item={item}
      onMove={vi.fn()}
      onClose={vi.fn()}
      returnFocus={createRef<HTMLElement>()}
    />,
  );
}
const onPhone = () =>
  screen.getByRole('dialog').closest('[data-phone]')?.getAttribute('data-phone');

afterEach(cleanup);

describe('on a phone', () => {
  it('is a sheet while it is one choice', () => {
    showAmong(13);
    expect(onPhone()).toBe('sheet');
  });

  it('takes the whole screen once the modules are searched, for the keyboard', () => {
    showAmong(14);
    expect(onPhone()).toBe('full');
  });
});
