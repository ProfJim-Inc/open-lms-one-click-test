import { cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { anId } from '../../../../../../test/org-units';
import { namesBefore, pageOf } from '../../../../../../test/pages';
import { aPerson } from '../../../../../../test/people';
import { pickFromLaterPage } from '../../../../../../test/picker';
import { renderInTheme } from '../../../../../../test/render';
import { findPeopleAction } from '../actions';
import { PersonPicker } from '../PersonPicker';

vi.mock('../actions', () => ({ findPeopleAction: vi.fn() }));

afterEach(cleanup);

it('reaches a person whose exact name sorts after more than 20 other matches', async () => {
  const people = [...namesBefore('Kim', 45), 'Kim'].map((displayName) =>
    aPerson({ id: anId(), displayName }),
  );
  vi.mocked(findPeopleAction).mockImplementation(async (_text, after) => ({
    kind: 'found',
    ...pageOf(people, after),
  }));
  const onPick = vi.fn();
  renderInTheme(<PersonPicker label="Person" picked={null} onPick={onPick} />);
  const picker = { button: /^Person/, search: 'Find a person', find: findPeopleAction };
  await pickFromLaterPage(picker, 'Kim', 2);
  expect(onPick).toHaveBeenCalledWith(people.at(-1));
});
