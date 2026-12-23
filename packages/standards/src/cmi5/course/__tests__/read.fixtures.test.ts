import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readCmi5CourseStructure } from '../read.js';
import { type Cmi5Course } from '../types.js';

function fixture(name: string): string {
  return readFileSync(new URL(`../__fixtures__/${name}`, import.meta.url), 'utf8');
}

function read(name: string): { course: Cmi5Course; warnings: string[] } {
  const result = readCmi5CourseStructure(fixture(name));
  if (!result.ok) {
    throw new Error(`expected ${name} to be accepted: ${JSON.stringify(result.problems)}`);
  }
  return { course: result.course, warnings: result.warnings.map((warning) => warning.code) };
}

describe('a course with one AU', () => {
  it('reads without warnings', () => {
    expect(read('single-au.xml').warnings).toEqual([]);
  });

  it('describes the course, white space removed (13.1)', () => {
    const { course } = read('single-au.xml');
    const au = {
      kind: 'au',
      id: 'https://courses.example.org/cmi5/water-cycle/aus/intro',
      title: [{ lang: 'en-GB', text: 'Introduction' }],
      description: [{ lang: 'en-GB', text: 'Evaporation, condensation and rain.' }],
      objectiveIds: [],
      url: 'content/intro/index.html',
      location: { kind: 'package', href: 'content/intro/index.html' },
      launchable: true,
      moveOn: 'Completed',
      masteryScore: null,
      launchMethod: 'AnyWindow',
      activityType: null,
      launchParameters: null,
      entitlementKey: null,
      blockIds: [],
    };
    expect(course).toEqual({
      id: 'https://courses.example.org/cmi5/water-cycle',
      title: [{ lang: 'en-GB', text: 'The water cycle' }],
      description: [
        { lang: 'en-GB', text: 'How water moves between the sea, the sky and the land.' },
      ],
      objectives: [],
      children: [au],
      aus: [au],
      blocks: [],
    });
  });
});

describe('a course with nested blocks and objectives', () => {
  it('warns only about the external AU', () => {
    expect(read('nested-blocks.xml').warnings).toEqual(['external-url']);
  });

  it('lists every AU in document order with the blocks it is in', () => {
    const { course } = read('nested-blocks.xml');
    expect(
      course.aus.map((au) => [
        au.id.split('/').at(-1),
        au.blockIds.map((id) => id.split('/').at(-1)),
      ]),
    ).toEqual([
      ['igneous', ['kinds']],
      ['sedimentary', ['kinds']],
      ['quiz', ['cycle']],
      ['reading', ['cycle', 'extra']],
    ]);
    expect(course.blocks.map((block) => block.id.split('/').at(-1))).toEqual([
      'kinds',
      'cycle',
      'extra',
    ]);
    expect(course.children.map((node) => node.kind)).toEqual(['block', 'block']);
  });

  it('reads the AU attributes and elements (13.1.4)', () => {
    const [igneous, sedimentary, quiz, reading] = read('nested-blocks.xml').course.aus;
    expect(igneous).toMatchObject({
      moveOn: 'CompletedOrPassed',
      masteryScore: 0.8,
      launchMethod: 'AnyWindow',
      location: { kind: 'package', href: 'igneous/index.html?lang=en' },
      launchParameters: '{"level":"intro"}',
      entitlementKey: 'rocks-2026',
    });
    expect(sedimentary).toMatchObject({ moveOn: 'NotApplicable', masteryScore: null });
    expect(quiz).toMatchObject({
      launchMethod: 'OwnWindow',
      moveOn: 'CompletedAndPassed',
      masteryScore: 0.5,
      activityType: 'http://adlnet.gov/expapi/activities/assessment',
      objectiveIds: ['https://courses.example.org/objectives/rock-cycle'],
      location: { kind: 'external', url: 'https://quiz.example.net/rocks/start' },
    });
    expect(reading).toMatchObject({
      moveOn: 'Passed',
      title: [{ lang: null, text: 'Reading' }],
      location: { kind: 'package', href: 'reading/start.html#top' },
    });
  });

  it('reads the objectives and the block references (13.1.2, 13.1.3)', () => {
    const { course } = read('nested-blocks.xml');
    expect(course.objectives.map((objective) => objective.id)).toEqual([
      'https://courses.example.org/objectives/identify-rock',
      'https://courses.example.org/objectives/rock-cycle',
    ]);
    expect(course.blocks[0]?.objectiveIds).toEqual([
      'https://courses.example.org/objectives/identify-rock',
    ]);
    expect(course.title).toEqual([
      { lang: 'en-GB', text: 'Rocks and minerals' },
      { lang: 'fr-FR', text: 'Roches et minéraux' },
    ]);
  });
});

describe('a course with extensions (13.1.5)', () => {
  it('ignores elements and attributes from other namespaces, one warning for each name', () => {
    const { course, warnings } = read('extended.xml');
    expect(warnings).toEqual(['extension-ignored', 'extension-ignored', 'extension-ignored']);
    expect(course.aus).toHaveLength(1);
  });
});
