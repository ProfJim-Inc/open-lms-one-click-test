import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../test/render';
import type { CourseCard, LearnerHome } from '../../../_home/model';
import { Home } from '../Home';
import { SECTION_ICONS } from '../section-icons';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);

const skills = (count: number): LearnerHome['skills'] =>
  Array.from({ length: count }, (_, index) => ({
    id: `s${index + 1}`,
    title: `Skill ${index + 1}`,
    score: 50,
    href: `/skills/s${index + 1}`,
  }));
const courses: CourseCard[] = [
  { id: 'a', title: 'Fire safety', state: 'in_progress', percent: 40, href: '/courses/a' },
  { id: 'b', title: 'First aid', state: 'not_started', percent: null, href: '/courses/b' },
  { id: 'c', title: 'Ladders', state: 'completed', percent: 100, href: '/courses/c' },
];
const show = (home: Partial<LearnerHome>) =>
  renderInTheme(<Home home={{ coach: null, skills: [], ...home }} />);
const titles = () => screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent);

afterEach(cleanup);

describe('the skill cards', () => {
  it('has no arrows when two rows hold them at every width', () => {
    show({ skills: skills(2) });
    expect(titles()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });
});

describe('the courses, while there are no skills', () => {
  it('shows each with its state and how far it is', () => {
    show({ courses });
    const list = within(screen.getByRole('list', { name: 'Your courses' }));
    expect(list.getAllByRole('listitem').map((card) => card.textContent)).toEqual([
      'Fire safety40%Upskill',
      'First aidUpskill',
      'Ladders100%Upskill',
    ]);
    expect(screen.getByRole('img', { name: 'In progress' })).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Upskill in Fire safety' });
    expect(link.getAttribute('href')).toBe('/courses/a');
  });

  it.each([
    ['none yet', [], 'No courses yet', 'When someone enrolls you in a course, it shows here.'],
    ['not loaded', null, 'Your courses could not load.', null],
  ])('says so on one small card, with no wide panel around it: %s', (_, none, title, text) => {
    const { container } = show({ courses: none });
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeTruthy();
    expect(titles()).toEqual([title]);
    expect(text === null || screen.getByText(text)).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: 'Try again' })).toHaveLength(text ? 0 : 1);
    expect(container.querySelector('[data-coach]')).toBeNull();
    expect(container.querySelector('path')?.getAttribute('d')).toBe(SECTION_ICONS.courses);
  });

  it('says so when every course is finished and none is left to show', () => {
    show({ courses: [], hasFinishedAll: true });
    expect(titles()).toEqual(['You have finished all your courses.']);
  });

  it('keeps the card beside the coach when there is one', () => {
    const coach = { name: 'Ada', image: null, href: 'https://coach.example.org' };
    const { container } = show({ courses: [], coach });
    const beside = within(container.querySelector<HTMLElement>('[data-coach="on"]')!);
    expect(beside.getByRole('region', { name: 'Your coach' })).toBeTruthy();
    expect(beside.getByRole('heading', { name: 'No courses yet' })).toBeTruthy();
  });
});
