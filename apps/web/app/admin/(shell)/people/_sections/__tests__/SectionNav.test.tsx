import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { renderInTheme } from '../../../../../../test/render';
import { SectionNav } from '../SectionNav';
import { seesEveryone } from '../scope';

afterEach(cleanup);

const TEAM_MANAGER = { ...personWith(), unitRoles: [] };

describe('who sees everyone', () => {
  it.each(['manager', 'admin', 'it_admin'] as const)('a %s across the organisation', (role) => {
    expect(seesEveryone(personWith(role))).toBe(true);
  });

  it('not a person who sees people over their teams only', () => {
    expect(seesEveryone(TEAM_MANAGER)).toBe(false);
  });
});

describe('the two halves of the People section', () => {
  it('are both offered to a person who sees everyone', () => {
    renderInTheme(<SectionNav current="people" />);
    const tabs = within(screen.getByRole('tablist', { name: 'People and groups' }));
    expect(
      tabs.getAllByRole('tab').map((tab) => [tab.textContent, tab.getAttribute('href')]),
    ).toEqual([
      ['People', '/admin/people'],
      ['Groups', '/admin/people/groups'],
    ]);
    expect(tabs.getByRole('tab', { selected: true }).textContent).toBe('People');
  });

  it('are not drawn for a person who sees only their teams: groups are closed to them', () => {
    renderInTheme(<SectionNav current="people" everyone={false} />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Groups' })).toBeNull();
  });
});
