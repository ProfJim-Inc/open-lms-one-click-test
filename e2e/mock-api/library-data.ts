// What the mock API's library holds, newest first.
import type { LibraryContent, LibraryItem } from '@open-lms/contracts';

type Kind = LibraryContent['kind'];

const TITLES: readonly (readonly [Kind, string])[] = [
  ['video', 'Why price objections happen'],
  ['roleplay', 'Renewal call with a tough buyer'],
  ['coach', 'Sales coach'],
  ['video', 'Discovery questions that work'],
  ['link', 'Our pricing page'],
  ['link', 'Sales playbook'],
  ['roleplay', 'Handling a refund request'],
  ['coach', 'Manager coach'],
  ['video', 'Product tour'],
  ['link', 'Security basics'],
  ['roleplay', 'First call with a new customer'],
  ['link', 'How to give feedback'],
  ['video', 'A day in support'],
  ['coach', 'Writing coach'],
  ['link', 'Travel policy'],
  ['video', 'Welcome to the team'],
];

function contentOf(kind: Kind, index: number): LibraryContent {
  if (kind === 'link') {
    return { kind, url: `https://learn.example.org/${index}`, completionRule: 'on_confirm' };
  }
  if (kind === 'video') {
    return {
      kind,
      url: `https://media.example.org/${index}.mp4`,
      file: null,
      durationSeconds: 240,
      completionPercent: 90,
    };
  }
  return { kind, url: `https://${kind}.example.org/`, targetId: `item-${index}` };
}

const itemOf = (kind: Kind, title: string, index: number): LibraryItem => ({
  id: `33333333-3333-4333-8333-${String(index).padStart(12, '0')}`,
  title,
  description: null,
  content: contentOf(kind, index),
  thumbnailUrl: null,
  usedInCourses: 0,
  archivedAt: null,
  createdAt: '2026-12-02T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
});

export const LIBRARY_ITEMS: readonly LibraryItem[] = TITLES.map(([kind, title], index) =>
  itemOf(kind, title, index),
);

const FIRST_OF_MANY = 1000;

/** "Handout 1", "Handout 2" and so on: links, for a library of several pages. */
export const manyLinks = (count: number): LibraryItem[] =>
  Array.from({ length: count }, (_, index) =>
    itemOf('link', `Handout ${index + 1}`, FIRST_OF_MANY + index),
  );
