import { cleanup } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { anId } from '../../../../../../../test/org-units';
import { namesBefore, pageOf } from '../../../../../../../test/pages';
import { aPerson } from '../../../../../../../test/people';
import { pickFromLaterPage } from '../../../../../../../test/picker';
import { renderInTheme } from '../../../../../../../test/render';
import { findPeopleAction } from '../../../../people/_pick/actions';
import * as C from '../../_copy/screen';
import { PartyFilter } from '../PartyFilter';

vi.mock('../../../../people/_pick/actions', () => ({ findPeopleAction: vi.fn() }));

afterEach(cleanup);

it('reaches a person whose exact name sorts after more than 20 other matches', async () => {
  const people = [...namesBefore('Kim', 25), 'Kim'].map((displayName) =>
    aPerson({ id: anId(), displayName }),
  );
  vi.mocked(findPeopleAction).mockImplementation(async (_text, after) => ({
    kind: 'found',
    ...pageOf(people, after),
  }));
  const onChange = vi.fn();
  const props: ComponentProps<typeof PartyFilter> = {
    label: 'Changed by',
    anyone: 'Anyone',
    prefix: 'By',
    value: null,
    name: null,
    onChange,
  };
  renderInTheme(<PartyFilter {...props} />);
  const picker = { button: /^Changed by/, search: C.FIND_PERSON, find: findPeopleAction };
  await pickFromLaterPage(picker, 'Kim');
  expect(onChange).toHaveBeenCalledWith(people.at(-1)?.id);
});
