import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { launchableItems, readScorm2004Manifest } from '../read.js';
import { type Scorm2004Manifest, type Scorm2004ManifestProblem } from '../types.js';

function fixture(name: string): string {
  return readFileSync(new URL(`../__fixtures__/${name}`, import.meta.url), 'utf8');
}

function read(name: string): { manifest: Scorm2004Manifest; warnings: Scorm2004ManifestProblem[] } {
  const result = readScorm2004Manifest(fixture(name));
  if (!result.ok) {
    throw new Error(`expected ${name} to be accepted: ${JSON.stringify(result.problems)}`);
  }
  return result;
}

describe('single-SCO package, 4th edition', () => {
  it('reads without warnings', () => {
    expect(read('single-sco.xml').warnings).toEqual([]);
  });

  it('describes the package', () => {
    expect(read('single-sco.xml').manifest).toEqual({
      identifier: 'ladder-safety',
      version: '1.0',
      schema: 'ADL SCORM',
      schemaVersion: '2004 4th Edition',
      edition: '4th',
      defaultOrganizationId: 'ladder-safety-org',
      unenforcedSequencing: [],
      organizations: [
        {
          identifier: 'ladder-safety-org',
          title: 'Ladder Safety',
          items: [
            {
              identifier: 'ladder-safety-item',
              title: 'Ladder Safety',
              isVisible: true,
              resourceId: 'ladder-safety-resource',
              scormType: 'sco',
              launchHref: 'index.html',
              parameters: null,
              dataFromLms: 'theme=light',
              timeLimitAction: 'continue,no message',
              completionThreshold: {
                threshold: 0.9,
                completedByMeasure: true,
                minProgressMeasure: 0.9,
                progressWeight: 1,
              },
              primaryObjective: {
                objectiveId: 'ladder-safety-quiz',
                satisfiedByMeasure: true,
                minNormalizedMeasure: 0.8,
                scaledPassingScore: 0.8,
              },
              objectiveIds: ['ladder-safety-quiz'],
              maxTimeAllowed: null,
              hideLmsUi: [],
              children: [],
            },
          ],
        },
      ],
      resources: [
        {
          identifier: 'ladder-safety-resource',
          type: 'webcontent',
          scormType: 'sco',
          href: 'index.html',
          files: ['index.html', 'scripts/course.js', 'media/intro.mp4'],
          dependencies: [],
        },
      ],
    });
  });
});

describe('multi-SCO package with sequencing, 3rd edition', () => {
  const { manifest, warnings } = read('multi-sco-sequenced.xml');
  const [organization] = manifest.organizations;
  const launchable = organization ? launchableItems(organization) : [];

  it('reports the edition', () => {
    expect(manifest.edition).toBe('3rd');
  });

  it('offers every SCO for launch, in document order', () => {
    expect(launchable.map((item) => [item.identifier, item.launchHref])).toEqual([
      ['welcome', 'content/welcome/index.html'],
      ['manual-handling', 'content/handling/index.html?lang=en'],
      ['forklift-awareness', 'content/forklift/index.html'],
    ]);
  });

  it('tells the admin about every kind of sequencing it will not enforce', () => {
    expect(manifest.unenforcedSequencing).toEqual([
      'control-mode-not-enforced',
      'sequencing-rules-not-enforced',
      'limit-conditions-not-enforced',
      'rollup-rules-not-enforced',
      'objective-maps-not-enforced',
      'delivery-controls-not-enforced',
    ]);
  });

  it('names the organization or item behind each warning, and reports nothing else', () => {
    expect(warnings.map((w) => `${w.identifier}: ${w.code}`)).toEqual([
      'induction-org: control-mode-not-enforced',
      'induction-org: rollup-rules-not-enforced',
      'modules: control-mode-not-enforced',
      'manual-handling: limit-conditions-not-enforced',
      'manual-handling: delivery-controls-not-enforced',
      'forklift-awareness: sequencing-rules-not-enforced',
      'forklift-awareness: limit-conditions-not-enforced',
      'forklift-awareness: delivery-controls-not-enforced',
      'forklift-awareness: objective-maps-not-enforced',
    ]);
  });

  it('takes settings from the shared definition, and lets the item replace part of it', () => {
    const settings = launchable.map((item) => ({
      id: item.identifier,
      threshold: item.completionThreshold?.threshold ?? null,
      passing: item.primaryObjective?.scaledPassingScore ?? null,
      objectives: item.objectiveIds,
      time: item.maxTimeAllowed,
      hidden: item.hideLmsUi,
    }));
    expect(settings).toEqual([
      {
        id: 'welcome',
        threshold: null,
        passing: null,
        objectives: [],
        time: null,
        hidden: ['previous'],
      },
      {
        id: 'manual-handling',
        threshold: 0.75,
        passing: 0.6,
        objectives: ['module-quiz'],
        time: 'PT45M',
        hidden: [],
      },
      {
        id: 'forklift-awareness',
        threshold: null,
        passing: 0.7,
        objectives: ['forklift-quiz', 'handling-done'],
        time: 'PT45M',
        hidden: [],
      },
    ]);
  });

  it('keeps the asset out of the launch list', () => {
    expect(manifest.resources.find((r) => r.identifier === 'shared-assets')?.scormType).toBe(
      'asset',
    );
    expect(manifest.resources[0]?.dependencies).toEqual(['shared-assets']);
  });
});
