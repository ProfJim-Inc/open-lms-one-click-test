import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { launchableItems, readScorm12Manifest } from '../read.js';
import { type Scorm12Manifest } from '../types.js';

function fixture(name: string): string {
  return readFileSync(new URL(`../__fixtures__/${name}`, import.meta.url), 'utf8');
}

function read(name: string): { manifest: Scorm12Manifest; warnings: string[] } {
  const result = readScorm12Manifest(fixture(name));
  if (!result.ok) {
    throw new Error(`expected ${name} to be accepted: ${JSON.stringify(result.problems)}`);
  }
  return { manifest: result.manifest, warnings: result.warnings.map((w) => w.code) };
}

describe('single-SCO package', () => {
  it('reads without warnings', () => {
    expect(read('single-sco.xml').warnings).toEqual([]);
  });

  it('describes the package', () => {
    const { manifest } = read('single-sco.xml');
    expect(manifest).toEqual({
      identifier: 'fire-safety-basics',
      version: '1.0',
      schema: 'ADL SCORM',
      schemaVersion: '1.2',
      defaultOrganizationId: 'fire-safety-org',
      organizations: [
        {
          identifier: 'fire-safety-org',
          title: 'Fire Safety Basics',
          items: [
            {
              identifier: 'fire-safety-item',
              title: 'Fire Safety Basics',
              isVisible: true,
              resourceId: 'fire-safety-resource',
              scormType: 'sco',
              launchHref: 'index_lms.html',
              parameters: null,
              masteryScore: 80,
              maxTimeAllowed: null,
              timeLimitAction: null,
              dataFromLms: null,
              prerequisites: null,
              children: [],
            },
          ],
        },
      ],
      resources: [
        {
          identifier: 'fire-safety-resource',
          type: 'webcontent',
          scormType: 'sco',
          href: 'index_lms.html',
          files: [
            'index_lms.html',
            'story_content/frame.js',
            'story_content/slides/slide 1.js',
            'lms/scormdriver.js',
          ],
          dependencies: [],
        },
      ],
    });
  });

  it('survives a JSON round trip unchanged', () => {
    const { manifest } = read('single-sco.xml');
    expect(JSON.parse(JSON.stringify(manifest))).toEqual(manifest);
  });
});

describe('multi-SCO package with nested items and xml:base', () => {
  const { manifest, warnings } = read('multi-sco.xml');
  const [organization] = manifest.organizations;

  it('reads without warnings', () => {
    expect(warnings).toEqual([]);
  });

  it('keeps both organizations and picks the declared default', () => {
    expect(manifest.organizations.map((o) => o.identifier)).toEqual([
      'induction-org',
      'quiz-only-org',
    ]);
    expect(manifest.defaultOrganizationId).toBe('induction-org');
  });

  it('keeps nested items in document order', () => {
    const outline = (items: typeof organization.items): unknown[] =>
      items.map((item) => [item.identifier, outline(item.children)]);
    expect(outline(organization.items)).toEqual([
      [
        'module-1',
        [
          ['lesson-welcome', []],
          ['lesson-building', []],
        ],
      ],
      [
        'module-2',
        [
          [
            'unit-safety',
            [
              ['lesson-safety', []],
              ['handout', []],
            ],
          ],
          ['final-quiz', []],
        ],
      ],
    ]);
  });

  it('applies xml:base from manifest, resources and resource to launch hrefs', () => {
    expect(launchableItems(organization).map((item) => [item.identifier, item.launchHref])).toEqual(
      [
        ['lesson-welcome', 'course/content/welcome/index.html'],
        ['lesson-building', 'course/content/building/index.html?start=lobby&floor=2&wing=east'],
        ['lesson-safety', 'course/content/safety/launch.html#intro'],
        ['handout', 'course/content/safety/handout.pdf'],
        ['final-quiz', 'course/content/quiz/quiz.html'],
      ],
    );
  });

  it('applies xml:base to file lists and keeps dependencies', () => {
    const welcome = manifest.resources.find((r) => r.identifier === 'res-welcome');
    expect(welcome?.files).toEqual([
      'course/content/welcome/index.html',
      'course/content/welcome/media/intro.mp4',
    ]);
    expect(welcome?.dependencies).toEqual(['res-shared']);
    const shared = manifest.resources.find((r) => r.identifier === 'res-shared');
    expect(shared).toMatchObject({
      href: null,
      scormType: 'asset',
      files: ['course/content/shared/api-wrapper.js', 'course/content/shared/styles.css'],
    });
  });

  it('marks a container item as not launchable', () => {
    expect(organization.items[0]).toMatchObject({
      identifier: 'module-1',
      title: 'Module 1: Getting started',
      resourceId: null,
      scormType: null,
      launchHref: null,
    });
  });

  it('decodes entities and CDATA in titles', () => {
    const [welcome, building] = organization.items[0]?.children ?? [];
    expect(welcome?.title).toBe('Welcome & overview');
    expect(building?.title).toBe('Finding your way <around>');
  });

  it('reads the ADL item settings', () => {
    const [welcome, building] = organization.items[0]?.children ?? [];
    expect(welcome).toMatchObject({
      dataFromLms: 'theme=light;lang=en',
      masteryScore: null,
      prerequisites: null,
    });
    expect(building).toMatchObject({
      parameters: '?floor=2&wing=east',
      prerequisites: { script: 'lesson-welcome', type: 'aicc_script' },
      maxTimeAllowed: '00:45:00',
      timeLimitAction: 'continue,message',
    });
    const quiz = organization.items[1]?.children[1];
    expect(quiz).toMatchObject({
      masteryScore: 70.5,
      maxTimeAllowed: '0001:00:00.00',
      timeLimitAction: 'exit,message',
      prerequisites: {
        script: 'lesson-welcome&lesson-building&lesson-safety',
        type: 'aicc_script',
      },
    });
  });

  it('tells SCOs from assets and visible from hidden', () => {
    const [safety, handout] = organization.items[1]?.children[0]?.children ?? [];
    expect(safety).toMatchObject({ scormType: 'sco', isVisible: true });
    expect(handout).toMatchObject({ scormType: 'asset', isVisible: false });
  });

  it('lets two items in different organizations launch the same resource', () => {
    const quizOnly = manifest.organizations[1];
    expect(quizOnly?.items[0]).toMatchObject({
      resourceId: 'res-quiz',
      launchHref: 'course/content/quiz/quiz.html',
      masteryScore: null,
    });
  });
});
