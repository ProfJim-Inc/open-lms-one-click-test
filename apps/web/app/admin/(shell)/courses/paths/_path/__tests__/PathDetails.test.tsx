import type { PathReport } from '@open-lms/contracts';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { aPath, pathCourses, PATH_ID } from '../../../../../../../test/learning-paths';
import { renderInTheme } from '../../../../../../../test/render';
import { PathDetails, rowsOf } from '../PathDetails';

afterEach(cleanup);

const reportOf = (learners: number): PathReport => ({
  id: PATH_ID,
  title: 'Selling with confidence',
  learners,
  completed: learners === 0 ? 0 : 1,
  overdue: 0,
});

const termsOf = (...args: Parameters<typeof rowsOf>) => rowsOf(...args).map(([term]) => term);

it('says what a learning path is', () => {
  renderInTheme(<PathDetails path={aPath([])} report={null} isGiven={false} />);
  expect(screen.getByText(/A learning path is a set of courses people take in order/)).toBeTruthy();
});

it('counts nothing on a path with no courses that nobody has', () => {
  expect(termsOf({ path: aPath([]), report: reportOf(0), isGiven: false })).toEqual([]);
});

it('counts the courses once there are some, but not the people while nobody has it', () => {
  expect(termsOf({ path: aPath(), report: reportOf(0), isGiven: false })).toEqual(['Courses']);
});

it('counts the people once somebody has the path', () => {
  expect(termsOf({ path: aPath(), report: reportOf(4), isGiven: true })).toEqual([
    'Courses',
    'Learners',
    'Completed',
    'Overdue',
  ]);
});

it('counts the drafts among the courses', () => {
  const courses = [...pathCourses(1), { ...pathCourses(2)[0]!, published: false }];
  expect(termsOf({ path: aPath(courses), report: null, isGiven: null })).toEqual([
    'Courses',
    'Drafts',
  ]);
});

it('says a path nobody has is not assigned', () => {
  renderInTheme(<PathDetails path={aPath()} report={null} isGiven={false} />);
  expect(screen.getByText('Not assigned')).toBeTruthy();
});

it('says a path somebody has is assigned', () => {
  renderInTheme(<PathDetails path={aPath()} report={null} isGiven />);
  expect(screen.getByText('Assigned')).toBeTruthy();
});

it('says nothing of who has it to someone who may not see that', () => {
  renderInTheme(<PathDetails path={aPath()} report={null} isGiven={null} />);
  expect(screen.queryByText(/assigned/i)).toBeNull();
});
