import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Course } from '../../../../../_api/course-shape';
import {
  aCoach,
  aCourse,
  anUploadedVideo,
  aPackageCourse,
  aToolCourse,
  aVideo,
} from '../../../../../../test/courses';
import { renderInTheme } from '../../../../../../test/render';
import { curriculumOf } from '../course-modules';
import { Curriculum } from '../Curriculum';

function rowOf(course: Course) {
  renderInTheme(
    <>
      <h2 id="curriculum">Curriculum</h2>
      <Curriculum modules={curriculumOf(course)} labelledBy="curriculum" />
    </>,
  );
  return screen.getByRole('listitem');
}
const iconIn = (row: HTMLElement) => row.querySelector('[data-icon="newTab"]');

afterEach(cleanup);

describe('one item of the curriculum', () => {
  it.each([
    ['web page', aCourse(), 'learn.example.org/price', 'https://learn.example.org/price'],
    ['video', aVideo(), 'media.example.org/renewal.mp4', 'https://media.example.org/renewal.mp4'],
    ['coach', aCoach(), 'coach.example.org', 'https://coach.example.org/'],
  ])('shows on a %s that its name opens in a new tab', (_kind, course, name, href) => {
    const row = rowOf(course);
    const link = within(row).getByRole('link', { name: `${name} (opens in a new tab)` });
    expect(link.getAttribute('href')).toBe(href);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.textContent).toBe(name);
    expect(link.contains(iconIn(row))).toBe(true);
    expect(iconIn(row)?.getAttribute('aria-hidden')).toBe('true');
  });

  it.each([
    ['package', aPackageCourse('scorm'), 'SCORM package'],
    ['uploaded video', anUploadedVideo(), 'renewal-call.mp4'],
    ['outside tool', aToolCourse(), 'tool.example.org/launch'],
  ])('has no icon on a %s, which has no address to open', (_kind, course, name) => {
    const row = rowOf(course);
    expect(within(row).getAllByText(name).length).toBeGreaterThan(0);
    expect(within(row).queryByRole('link')).toBeNull();
    expect(iconIn(row)).toBeNull();
  });

  it('calls a page a web page, and says when it is done in a full thought', () => {
    const row = rowOf(aCourse());
    expect(within(row).getByText('Web page')).toBeTruthy();
    expect(within(row).getByText(/Done when the learner says they have finished$/)).toBeTruthy();
  });
});
