import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { learningSummary } from '../../../../test/learning';
import { navigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { levelOf } from '../../_home/model';
import { SAMPLE_HOME } from '../../_home/sample';
import { SAMPLE_SKILLS, SAMPLE_UPSKILL } from '../../_learning/sample';
import { SAMPLE_COURSES } from '../../_learning/sample-courses';
import { SAMPLE_COURSE_LIST } from '../../_learning/sample-list';
import { sampleSummary } from '../../_learning/sample-summary';
import { totalsOf } from '../../_learning/totals';
import { THEMES, themeFrom } from '../index';
import type { LearnerTheme } from '../types';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

const NOW = new Date('2026-12-22T10:00:00.000Z');
const LEARNING = { courses: totalsOf(sampleSummary(NOW)), skills: SAMPLE_SKILLS };
const NONE = { total: 0, notStarted: 0, inProgress: 0, completed: 0 };
const NO_LEARNING = { courses: totalsOf(learningSummary({ courses: NONE })), skills: [] };
const BRAND = { logo: 'Example', picture: null, owner: 'Example' };

afterEach(cleanup);

it('gives every theme its own id', () => {
  expect(new Set(THEMES.map(({ id }) => id)).size).toBe(THEMES.length);
});

it('picks the named theme, and the first one for a name it does not know', () => {
  const other: LearnerTheme = { ...THEMES[0], id: 'other' };
  expect(themeFrom('other', [THEMES[0], other])).toBe(other);
  expect(themeFrom('gone', [THEMES[0], other])).toBe(THEMES[0]);
  expect(themeFrom(undefined)).toBe(THEMES[0]);
});

// Any theme added to THEMES has to pass these too.
describe.each(THEMES)('$name', ({ Shell, Home }) => {
  const frame = { brand: BRAND, look: null, background: null, signOutPath: null };

  it('draws the menu, marks the open page, and holds the screen', () => {
    navigation.pathname = '/courses';
    renderInTheme(
      <Shell person={{ name: 'Asha', hasAdminAccess: false }} {...frame}>
        <Home home={SAMPLE_HOME} />
      </Shell>,
    );
    const link = (name: string) => screen.getByRole('link', { name });
    expect(link('Home').getAttribute('href')).toBe('/');
    expect(link('Courses').getAttribute('aria-current')).toBe('page');
    expect(link('Settings').getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('main').id).toBe('learner-main');
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeTruthy();
    for (const { title } of SAMPLE_HOME.skills) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeTruthy();
    }
  });

  it('draws no menu while nobody is signed in', () => {
    renderInTheme(
      <Shell person={null} {...frame}>
        text
      </Shell>,
    );
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('main').textContent).toBe('text');
  });

  it('works without a coach', () => {
    renderInTheme(<Home home={{ ...SAMPLE_HOME, coach: null }} />);
    expect(screen.queryByText('Talk to your coach')).toBeNull();
    expect(screen.getByText('Lead generation')).toBeTruthy();
  });
});

describe.each(THEMES)('$name, the other screens', (theme) => {
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('swaps the active course, and keeps finished ones apart', () => {
    renderInTheme(<theme.Courses first={SAMPLE_COURSE_LIST} />);
    const active = () => within(screen.getByRole('region', { name: 'Active course' }));
    expect(active().getByText('Sales onboarding')).toBeTruthy();
    press('Make active: New managers');
    expect(active().getByText('New managers')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('New managers');
    expect(screen.getByText('Sales onboarding')).toBeTruthy();
    expect(screen.queryByText('Product knowledge')).toBeNull();
    press('Finished');
    expect(screen.getByText('Product knowledge')).toBeTruthy();
  });

  it('offers the next item of a course, and holds back what is not open yet', () => {
    renderInTheme(<theme.Course course={SAMPLE_COURSES[0]!} />);
    expect(
      screen.getByRole('link', { name: 'Start Renewal call with a tough buyer' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Ask the sales coach' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Pricing check/ })).toBeNull();
  });

  it('opens an item that is done again, and says it is done', () => {
    renderInTheme(<theme.Course course={SAMPLE_COURSES[0]!} />);
    const row = within(screen.getByText('Welcome').closest('li')!);
    expect(row.getByText('Done')).toBeTruthy();
    expect(row.getByRole('link', { name: 'Open Welcome again' })).toBeTruthy();
  });

  it('keeps a finished course finished when an item was added since', () => {
    const [course] = SAMPLE_COURSES;
    const { rerender } = renderInTheme(
      <theme.Course course={{ ...course!, finishedOn: '2026-12-08T12:00:00.000Z' }} />,
    );
    expect(screen.getByText('8 Dec 2026')).toBeTruthy();
    expect(screen.getByText(/3 items were added since then/).textContent).toContain(
      'The course stays completed.',
    );
    rerender(<theme.Course course={SAMPLE_COURSES.at(-1)!} />);
    expect(screen.queryByText(/added since then/)).toBeNull();
  });

  it('lists what helps with a skill by kind, and says when there is none', () => {
    renderInTheme(<theme.Upskill upskill={{ ...SAMPLE_UPSKILL[0]!, assessments: [] }} />);
    expect(screen.getByRole('link', { name: 'Start Sales onboarding' })).toBeTruthy();
    press('Roleplay');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    press('Assessments');
    expect(screen.getByText('No assessments here yet.')).toBeTruthy();
  });

  it('opens analytics on the asked skill, and handles none, one and many sessions', () => {
    renderInTheme(<theme.Analytics learning={LEARNING} skill="closing-deals" />);
    expect(screen.getByText('No scores yet')).toBeTruthy();
    press('Discovery calls');
    expect(screen.getByRole('img', { name: 'Not enough sessions yet' })).toBeTruthy();
    press('Sales operations');
    expect(screen.getByText('+18')).toBeTruthy();
  });

  it.each([
    [
      'courses',
      <theme.Courses key="1" first={{ items: [], nextCursor: null }} />,
      'No courses yet',
    ],
    [
      'courses to add up',
      <theme.Analytics key="2" learning={NO_LEARNING} />,
      'Your progress shows here once you have a course.',
    ],
    [
      'connectors',
      <theme.Settings key="3" connectors={[]} />,
      'Your admin has not turned on any connectors yet.',
    ],
  ])('says so when there are no %s', (_, page, text) => {
    renderInTheme(page);
    expect(screen.getByText(text)).toBeTruthy();
  });
});

it('sorts scores into levels', () => {
  expect([null, 0, 49, 50].map((score) => levelOf({ score }))).toEqual([
    'not_started',
    'needs_work',
    'needs_work',
    'on_track',
  ]);
});
