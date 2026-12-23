import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import { PageLoading, PageNotFound, PageRefused, SectionPlaceholder } from '../pages';
import type { ShellEntry } from '../shell-model';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

const PEOPLE: ShellEntry = {
  key: 'people',
  label: 'People',
  path: '/admin/people',
  icon: 'users',
  summary: 'Add people, put them in groups, turn accounts on and off.',
};
const headings = () => screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent);

afterEach(cleanup);

describe('a section that is not built yet', () => {
  it('has the section name as its one heading', () => {
    renderInTheme(<SectionPlaceholder entry={PEOPLE} />);
    expect(headings()).toEqual(['People']);
  });

  it('says plainly that it arrives later', () => {
    renderInTheme(<SectionPlaceholder entry={PEOPLE} />);
    expect(screen.getByText('This section is not built yet')).toBeTruthy();
  });

  it('offers no control that would lead nowhere', () => {
    renderInTheme(<SectionPlaceholder entry={PEOPLE} />);
    expect(screen.queryAllByRole('link').concat(screen.queryAllByRole('button'))).toEqual([]);
  });
});

describe('a refused page', () => {
  it('says there is no access, as its one heading', () => {
    renderInTheme(<PageRefused label="Roles" />);
    expect(headings()).toEqual(['You do not have access to this page']);
  });

  it('leads back to Home', () => {
    renderInTheme(<PageRefused label="Roles" />);
    expect(screen.getByRole('link', { name: 'Go to Home' }).getAttribute('href')).toBe('/admin');
  });
});

describe('an address nothing lives at', () => {
  it('says so, as its one heading', () => {
    renderInTheme(<PageNotFound />);
    expect(headings()).toEqual(['This page does not exist']);
  });

  it('leads back to Home', () => {
    renderInTheme(<PageNotFound />);
    expect(screen.getByRole('link', { name: 'Go to Home' }).getAttribute('href')).toBe('/admin');
  });
});

describe('while a page loads', () => {
  it('tells assistive technology that it is loading', () => {
    renderInTheme(<PageLoading />);
    expect(screen.getByRole('status').textContent).toBe('Loading page');
  });
});
