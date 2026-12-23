import { describe, expect, it } from 'vitest';
import { launchableItems, readScorm2004Manifest } from '../read.js';
import {
  type Scorm2004Item,
  type Scorm2004Manifest,
  type Scorm2004ManifestProblem,
} from '../types.js';

// These tests check what is read, not how fast, so a busy machine gets all the time it needs.
const SLOW_MACHINE = 60_000;

const NAMESPACES = [
  'xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"',
  'xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"',
  'xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3"',
  'xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3"',
  'xmlns:imsss="http://www.imsglobal.org/xsd/imsss"',
].join(' ');

const RESOURCES =
  '<resources><resource identifier="res" type="webcontent" adlcp:scormType="sco" href="index.html"/></resources>';

interface Parts {
  /** Text of schemaversion, or null to leave the metadata out. */
  version?: string | null;
  schema?: string;
  /** Children of the one item. */
  item?: string;
  /** Extra children of the organization. */
  organization?: string;
  /** Extra children of the manifest, such as a sequencing collection. */
  extra?: string;
  resources?: string;
  namespaces?: string;
}

function manifest(parts: Parts = {}): string {
  const { version = '2004 4th Edition', schema = 'ADL SCORM' } = parts;
  const metadata =
    version === null
      ? ''
      : `<metadata><schema>${schema}</schema><schemaversion>${version}</schemaversion></metadata>`;
  return `<?xml version="1.0"?>
<manifest identifier="course" version="1" ${parts.namespaces ?? NAMESPACES}>
  ${metadata}
  <organizations default="org">
    <organization identifier="org">
      <title>Sample course</title>
      <item identifier="item" identifierref="res">
        <title>Lesson</title>
        ${parts.item ?? ''}
      </item>
      ${parts.organization ?? ''}
    </organization>
  </organizations>
  ${parts.resources ?? RESOURCES}
  ${parts.extra ?? ''}
</manifest>`;
}

interface Accepted {
  manifest: Scorm2004Manifest;
  warnings: Scorm2004ManifestProblem[];
}

function accepted(text: string): Accepted {
  const result = readScorm2004Manifest(text);
  if (!result.ok) {
    throw new Error(`rejected: ${JSON.stringify(result.problems)}`);
  }
  return result;
}

function rejected(text: string): string[] {
  const result = readScorm2004Manifest(text);
  if (result.ok) {
    throw new Error('expected the manifest to be rejected');
  }
  return result.problems.filter((p) => p.severity === 'error').map((p) => p.code);
}

function firstItem(text: string): Scorm2004Item {
  const [item] = accepted(text).manifest.organizations[0]?.items ?? [];
  if (item === undefined) {
    throw new Error('no item');
  }
  return item;
}

function codes(text: string): string[] {
  return accepted(text).warnings.map((w) => w.code);
}

const sequencing = (inner: string, attributes = ''): string =>
  `<imsss:sequencing ${attributes}>${inner}</imsss:sequencing>`;

describe('readScorm2004Manifest: schema and edition', () => {
  it.each([
    ['2004 4th Edition', '4th'],
    ['2004 3rd Edition', '3rd'],
    ['CAM 1.3', '2nd'],
    ['2004 2nd Edition', '2nd'],
    ['  2004   4TH  edition ', '4th'],
    ['cam 1.3', '2nd'],
  ])('reports schemaversion "%s" as the %s edition', (version, edition) => {
    const result = accepted(manifest({ version }));
    expect(result.manifest.edition).toBe(edition);
    expect(result.manifest.schema).toBe('ADL SCORM');
    expect(result.warnings).toEqual([]);
  });

  it('refuses a SCORM 1.2 manifest', () => {
    expect(rejected(manifest({ version: '1.2' }))).toEqual(['unsupported-schema-version']);
  });

  it('refuses a schemaversion it does not know', () => {
    expect(rejected(manifest({ version: '2004 5th Edition' }))).toEqual([
      'unsupported-schema-version',
    ]);
  });

  it('refuses another schema', () => {
    expect(rejected(manifest({ schema: 'IMS Content' }))).toEqual(['unsupported-schema']);
  });

  it('accepts a missing schemaversion when the SCORM 2004 namespace is used, and warns', () => {
    const result = accepted(manifest({ version: null }));
    expect(result.manifest.edition).toBeNull();
    expect(result.manifest.schemaVersion).toBeNull();
    expect(result.warnings.map((w) => w.code)).toEqual(['schema-version-missing']);
  });

  it('finds a SCORM 2004 namespace that is declared below the root', () => {
    const text = manifest({
      version: null,
      namespaces: 'xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"',
      resources:
        '<resources xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"><resource identifier="res" adlcp:scormType="sco" href="index.html"/></resources>',
    });
    expect(codes(text)).toEqual(['schema-version-missing']);
  });

  it('refuses a missing schemaversion when nothing says SCORM 2004', () => {
    const text = manifest({
      version: null,
      namespaces: 'xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"',
      resources: '<resources><resource identifier="res" href="index.html"/></resources>',
    });
    expect(rejected(text)).toEqual(['unsupported-schema-version']);
  });
});

describe('readScorm2004Manifest: hostile input is refused by the shared code', () => {
  it('refuses a document type declaration', () => {
    expect(rejected(`<!DOCTYPE manifest [<!ENTITY a "b">]>${manifest()}`)).toEqual([
      'doctype-not-allowed',
    ]);
  });

  it('refuses a manifest over the size limit', () => {
    const result = readScorm2004Manifest(manifest(), { maxLength: 100 });
    expect(result.ok ? [] : result.problems.map((p) => p.code)).toEqual(['too-large']);
  });

  it('refuses nesting over the depth limit', () => {
    const result = readScorm2004Manifest(manifest(), { maxDepth: 3 });
    expect(result.ok ? [] : result.problems.map((p) => p.code)).toEqual(['too-deep']);
  });

  it('refuses an undeclared entity', () => {
    expect(rejected(manifest({ item: '<adlcp:dataFromLMS>&bomb;</adlcp:dataFromLMS>' }))).toEqual([
      'invalid-xml',
    ]);
  });

  it.each([
    ['a path that climbs out of the package', '../outside.html'],
    ['a script address', 'javascript:alert(1)'],
    ['an absolute path', '/index.html'],
  ])('refuses a resource whose href is %s', (_label, href) => {
    const resources = `<resources><resource identifier="res" adlcp:scormType="sco" href="${href}"/></resources>`;
    expect(rejected(manifest({ resources }))).toContain('unsafe-href');
  });

  it('only warns about a resource on the web that no item launches', () => {
    const resources =
      '<resources><resource identifier="res" adlcp:scormType="sco" href="index.html"/><resource identifier="web" adlcp:scormType="asset" href="https://example.com/a.html"/></resources>';
    expect(codes(manifest({ resources }))).toEqual(['href-on-web']);
  });

  it('refuses something that is not a manifest', () => {
    expect(rejected('<course/>')).toEqual(['not-a-manifest']);
  });
});

describe('readScorm2004Manifest: organizations, items and resources', () => {
  it('reads the package description', () => {
    const { manifest: read } = accepted(manifest());
    expect(read.identifier).toBe('course');
    expect(read.version).toBe('1');
    expect(read.defaultOrganizationId).toBe('org');
    expect(read.organizations.map((o) => o.title)).toEqual(['Sample course']);
    expect(read.resources).toEqual([
      {
        identifier: 'res',
        type: 'webcontent',
        scormType: 'sco',
        href: 'index.html',
        files: [],
        dependencies: [],
      },
    ]);
    expect(read.unenforcedSequencing).toEqual([]);
  });

  it('gives an item with no settings its defaults', () => {
    expect(firstItem(manifest())).toEqual({
      identifier: 'item',
      title: 'Lesson',
      isVisible: true,
      resourceId: 'res',
      scormType: 'sco',
      launchHref: 'index.html',
      parameters: null,
      dataFromLms: null,
      timeLimitAction: null,
      completionThreshold: null,
      primaryObjective: null,
      objectiveIds: [],
      maxTimeAllowed: null,
      hideLmsUi: [],
      children: [],
    });
  });

  it('reads adlcp:scormType, with xml:base, files and parameters applied', () => {
    const resources = `<resources xml:base="content/">
      <resource identifier="res" adlcp:scormType="sco" xml:base="lesson/" href="start.html?mode=a">
        <file href="start.html"/><file href="../shared/app.js"/>
      </resource></resources>`;
    const text = manifest({ resources }).replace(
      '<item identifier="item" identifierref="res">',
      '<item identifier="item" identifierref="res" parameters="page=2">',
    );
    const { manifest: read } = accepted(text);
    expect(read.resources[0]?.files).toEqual([
      'content/lesson/start.html',
      'content/shared/app.js',
    ]);
    expect(firstItem(text).launchHref).toBe('content/lesson/start.html?mode=a&page=2');
  });

  it('treats a resource with no adlcp:scormType as an asset, and warns', () => {
    const resources = '<resources><resource identifier="res" href="index.html"/></resources>';
    const result = accepted(manifest({ resources }));
    expect(result.manifest.resources[0]?.scormType).toBe('asset');
    expect(result.warnings.map((w) => w.code)).toEqual(['scormtype-missing']);
    expect(result.warnings[0]?.message).toContain('adlcp:scormType');
  });

  it('lists launchable items in document order', () => {
    const text = manifest({
      organization:
        '<item identifier="folder"><title>Part two</title><item identifier="second" identifierref="res"><title>B</title></item></item>',
    });
    const [organization] = accepted(text).manifest.organizations;
    expect(organization && launchableItems(organization).map((i) => i.identifier)).toEqual([
      'item',
      'second',
    ]);
  });

  it('refuses an item that points at a missing resource', () => {
    const text = manifest().replace('identifierref="res"', 'identifierref="nowhere"');
    expect(rejected(text)).toContain('missing-resource');
  });

  it('refuses a duplicate identifier', () => {
    const text = manifest({
      organization: '<item identifier="item" identifierref="res"><title>Again</title></item>',
    });
    expect(rejected(text)).toEqual(['duplicate-identifier']);
  });
});

describe('readScorm2004Manifest: ADL item settings', () => {
  // adlcp_v1p3.xsd makes dataFromLMS an xs:string, which keeps all its white space, and REQ_65.3
  // hands it to the SCO as it is.
  it('reads adlcp:dataFromLMS (REQ_65.3) exactly as written, white space and all', () => {
    const item = '<adlcp:dataFromLMS>\n   &#32;mode=test \n</adlcp:dataFromLMS>';
    expect(firstItem(manifest({ item })).dataFromLms).toBe('\n    mode=test \n');
  });

  it('reads an empty adlcp:dataFromLMS as none', () => {
    const item = '<adlcp:dataFromLMS></adlcp:dataFromLMS>';
    expect(firstItem(manifest({ item })).dataFromLms).toBeNull();
  });

  it('counts dataFromLMS in characters, not in UTF-16 code units', () => {
    const item = `<adlcp:dataFromLMS>${'\u{1F600}'.repeat(4000)}</adlcp:dataFromLMS>`;
    expect(codes(manifest({ item }))).toEqual([]);
  });

  it('keeps dataFromLMS longer than cmi.launch_data must hold, and warns', () => {
    const item = `<adlcp:dataFromLMS>${'x'.repeat(4001)}</adlcp:dataFromLMS>`;
    expect(firstItem(manifest({ item })).dataFromLms).toHaveLength(4001);
    expect(codes(manifest({ item }))).toEqual(['data-from-lms-too-long']);
  });

  it.each(['exit,message', 'exit,no message', 'continue,message', 'continue,no message'])(
    'reads adlcp:timeLimitAction "%s" (REQ_79.3)',
    (action) => {
      const item = `<adlcp:timeLimitAction>${action}</adlcp:timeLimitAction>`;
      expect(firstItem(manifest({ item })).timeLimitAction).toBe(action);
    },
  );

  it('ignores a timeLimitAction outside the vocabulary, and warns', () => {
    const item = '<adlcp:timeLimitAction>stop</adlcp:timeLimitAction>';
    expect(firstItem(manifest({ item })).timeLimitAction).toBeNull();
    expect(codes(manifest({ item }))).toEqual(['invalid-time-limit-action']);
  });
});

describe('readScorm2004Manifest: adlcp:completionThreshold (REQ_60.3, REQ_60.4)', () => {
  const threshold = (attributes: string, text = ''): string =>
    manifest({
      item: `<adlcp:completionThreshold ${attributes}>${text}</adlcp:completionThreshold>`,
    });

  it('uses minProgressMeasure when completedByMeasure is true', () => {
    const item = firstItem(threshold('completedByMeasure="true" minProgressMeasure="0.8"'));
    expect(item.completionThreshold).toEqual({
      threshold: 0.8,
      completedByMeasure: true,
      minProgressMeasure: 0.8,
      progressWeight: 1,
    });
  });

  it('defaults minProgressMeasure to 1.0 when completedByMeasure is true', () => {
    expect(firstItem(threshold('completedByMeasure="true"')).completionThreshold?.threshold).toBe(
      1,
    );
  });

  it('defines no threshold when completedByMeasure is false', () => {
    const item = firstItem(threshold('completedByMeasure="false" minProgressMeasure="0.8"'));
    expect(item.completionThreshold).toEqual({
      threshold: null,
      completedByMeasure: false,
      minProgressMeasure: 0.8,
      progressWeight: 1,
    });
  });

  it('reads progressWeight', () => {
    const item = firstItem(threshold('completedByMeasure="true" progressWeight="0.25"'));
    expect(item.completionThreshold?.progressWeight).toBe(0.25);
  });

  it('accepts the element value of earlier editions as the threshold', () => {
    const text = threshold('', '0.75').replace('2004 4th Edition', '2004 3rd Edition');
    expect(firstItem(text).completionThreshold?.threshold).toBe(0.75);
    expect(codes(text)).toEqual([]);
  });

  it.each(['1.5', '-0.1', 'most'])('ignores the element value "%s", and warns', (value) => {
    const text = threshold('', value);
    expect(firstItem(text).completionThreshold?.threshold ?? null).toBeNull();
    expect(codes(text)).toEqual(['invalid-completion-threshold']);
  });

  it('lets the attributes win over an element value, and warns', () => {
    const text = threshold('completedByMeasure="true" minProgressMeasure="0.6"', '0.9');
    expect(firstItem(text).completionThreshold?.threshold).toBe(0.6);
    expect(codes(text)).toEqual(['completion-threshold-conflict']);
  });

  it.each([
    ['a minProgressMeasure above 1', 'completedByMeasure="true" minProgressMeasure="1.5"', ''],
    [
      'a minProgressMeasure that is not a number',
      'completedByMeasure="true" minProgressMeasure="most"',
      '',
    ],
    ['a negative progressWeight', 'completedByMeasure="true" progressWeight="-1"', ''],
    ['an element value above 1', '', '80'],
    ['a completedByMeasure that is not a boolean', 'completedByMeasure="yes"', ''],
  ])('ignores %s, and warns', (_label, attributes, text) => {
    expect(codes(threshold(attributes, text))).toEqual(['invalid-completion-threshold']);
  });

  it('falls back to the default for the one bad attribute', () => {
    const item = firstItem(threshold('completedByMeasure="true" minProgressMeasure="1.5"'));
    expect(item.completionThreshold?.threshold).toBe(1);
  });

  it('accepts 1 and 0 as booleans', () => {
    expect(firstItem(threshold('completedByMeasure="1"')).completionThreshold?.threshold).toBe(1);
    expect(
      firstItem(threshold('completedByMeasure="0"')).completionThreshold?.threshold,
    ).toBeNull();
  });
});

describe('readScorm2004Manifest: primary objective (REQ_74.3) and objective ids (REQ_72.3.3.1)', () => {
  const objectives = (inner: string): string =>
    manifest({ item: sequencing(`<imsss:objectives>${inner}</imsss:objectives>`) });
  const measured = (measure: string): string =>
    objectives(
      `<imsss:primaryObjective satisfiedByMeasure="true"><imsss:minNormalizedMeasure>${measure}</imsss:minNormalizedMeasure></imsss:primaryObjective>`,
    );

  it('reads minNormalizedMeasure as the scaled passing score when satisfiedByMeasure is true', () => {
    const text = objectives(
      '<imsss:primaryObjective objectiveID="main" satisfiedByMeasure="true"><imsss:minNormalizedMeasure>0.6</imsss:minNormalizedMeasure></imsss:primaryObjective>',
    );
    expect(firstItem(text).primaryObjective).toEqual({
      objectiveId: 'main',
      satisfiedByMeasure: true,
      minNormalizedMeasure: 0.6,
      scaledPassingScore: 0.6,
    });
    expect(codes(text)).toEqual([]);
  });

  it('uses 1.0 when satisfiedByMeasure is true and no measure is given', () => {
    const text = objectives('<imsss:primaryObjective satisfiedByMeasure="true"/>');
    expect(firstItem(text).primaryObjective).toEqual({
      objectiveId: null,
      satisfiedByMeasure: true,
      minNormalizedMeasure: 1,
      scaledPassingScore: 1,
    });
  });

  it('defines no passing score when satisfiedByMeasure is false, whatever the measure', () => {
    const text = objectives(
      '<imsss:primaryObjective objectiveID="main"><imsss:minNormalizedMeasure>0.6</imsss:minNormalizedMeasure></imsss:primaryObjective>',
    );
    expect(firstItem(text).primaryObjective?.scaledPassingScore).toBeNull();
  });

  it.each(['TRUE', 'yes', ''])('reads satisfiedByMeasure "%s" as false', (value) => {
    const text = objectives(`<imsss:primaryObjective satisfiedByMeasure="${value}"/>`);
    expect(firstItem(text).primaryObjective?.scaledPassingScore).toBeNull();
    expect(codes(text)).toEqual(value === '' ? [] : ['invalid-satisfied-by-measure']);
  });

  it.each(['true', '1', ' true '])('reads satisfiedByMeasure "%s" as true', (value) => {
    const text = objectives(`<imsss:primaryObjective satisfiedByMeasure="${value}"/>`);
    expect(firstItem(text).primaryObjective?.scaledPassingScore).toBe(1);
    expect(codes(text)).toEqual([]);
  });

  it('gives the SCO at most 400 objective ids, and warns about the rest', () => {
    const many = Array.from(
      { length: 401 },
      (_unused, n) => `<imsss:objective objectiveID="o${n}"/>`,
    ).join('');
    const text = objectives(`<imsss:primaryObjective objectiveID="main"/>${many}`);
    const ids = firstItem(text).objectiveIds;
    expect(ids).toHaveLength(400);
    expect(ids.slice(0, 2)).toEqual(['main', 'o0']);
    expect(codes(text)).toEqual(['too-many-objectives']);
  });

  it('accepts a negative measure down to -1', () => {
    expect(firstItem(measured('-0.5')).primaryObjective?.scaledPassingScore).toBe(-0.5);
  });

  it.each(['1.5', '-2', 'high'])('ignores the measure "%s", and warns', (measure) => {
    expect(firstItem(measured(measure)).primaryObjective?.scaledPassingScore).toBe(1);
    expect(codes(measured(measure))).toEqual(['invalid-min-normalized-measure']);
  });

  it('lists objective ids, the primary one first, each once', () => {
    const text = objectives(
      '<imsss:primaryObjective objectiveID="main"/><imsss:objective objectiveID="second"/><imsss:objective objectiveID="main"/><imsss:objective objectiveID="third"/>',
    );
    expect(firstItem(text).objectiveIds).toEqual(['main', 'second', 'third']);
  });

  it('leaves out an objective id that cannot be a cmi.objectives id, and warns', () => {
    const text = objectives(
      '<imsss:primaryObjective objectiveID="main objective"/><imsss:objective objectiveID="second"/>',
    );
    expect(firstItem(text).objectiveIds).toEqual(['second']);
    expect(firstItem(text).primaryObjective?.objectiveId).toBe('main objective');
    expect(codes(text)).toEqual(['invalid-objective-id']);
  });

  it('reads attemptAbsoluteDurationLimit as the time the SCO is told it has (REQ_70.3)', () => {
    const text = manifest({
      item: sequencing('<imsss:limitConditions attemptAbsoluteDurationLimit="PT1H30M"/>'),
    });
    expect(firstItem(text).maxTimeAllowed).toBe('PT1H30M');
  });

  // The imsss schema makes the limit an xs:duration, which may have any number of decimals of a
  // second; a timeinterval has two at most (RTE 4.1.1.7), so the rest are cut.
  it.each([
    ['PT30.000S', 'PT30.00S'],
    ['PT1M0.123456S', 'PT1M0.12S'],
    ['PT0.999S', 'PT0.99S'],
    ['PT2.5S', 'PT2.5S'],
  ])('hands the xs:duration %s to the SCO as the timeinterval %s', (limit, served) => {
    const text = manifest({
      item: sequencing(`<imsss:limitConditions attemptAbsoluteDurationLimit="${limit}"/>`),
    });
    expect(firstItem(text).maxTimeAllowed).toBe(served);
    expect(codes(text)).not.toContain('invalid-duration-limit');
  });

  it.each(['-PT1H', 'PT1.S', 'PT.5S'])('ignores the duration limit %s, and warns', (limit) => {
    const text = manifest({
      item: sequencing(`<imsss:limitConditions attemptAbsoluteDurationLimit="${limit}"/>`),
    });
    expect(firstItem(text).maxTimeAllowed).toBeNull();
    expect(codes(text)).toContain('invalid-duration-limit');
  });

  it('ignores a duration limit that is not a timeinterval, and warns', () => {
    const text = manifest({
      item: sequencing('<imsss:limitConditions attemptAbsoluteDurationLimit="90 minutes"/>'),
    });
    expect(firstItem(text).maxTimeAllowed).toBeNull();
    expect(codes(text)).toContain('invalid-duration-limit');
  });

  it('reads the LMS controls a SCO asks to have hidden', () => {
    const text = manifest({
      item: '<adlnav:presentation><adlnav:navigationInterface><adlnav:hideLMSUI>continue</adlnav:hideLMSUI><adlnav:hideLMSUI>previous</adlnav:hideLMSUI><adlnav:hideLMSUI>teleport</adlnav:hideLMSUI><adlnav:hideLMSUI>continue</adlnav:hideLMSUI></adlnav:navigationInterface></adlnav:presentation>',
    });
    expect(firstItem(text).hideLmsUi).toEqual(['continue', 'previous']);
    expect(codes(text)).toEqual(['invalid-hide-lms-ui']);
  });
});

const RULE =
  '<imsss:sequencingRules><imsss:preConditionRule><imsss:ruleConditions><imsss:ruleCondition condition="satisfied"/></imsss:ruleConditions><imsss:ruleAction action="skip"/></imsss:preConditionRule></imsss:sequencingRules>';
const ROLLUP_RULE =
  '<imsss:rollupRules><imsss:rollupRule childActivitySet="all"><imsss:rollupConditions><imsss:rollupCondition condition="completed"/></imsss:rollupConditions><imsss:rollupAction action="completed"/></imsss:rollupRule></imsss:rollupRules>';
const CONTROL_MODE = 'control-mode-not-enforced';
const LIMITS = 'limit-conditions-not-enforced';
const MAPS = 'objective-maps-not-enforced';
const RANDOM = 'randomization-not-enforced';
const DELIVERY = 'delivery-controls-not-enforced';
const ROLLUP = 'rollup-rules-not-enforced';
const FLOW = '<imsss:controlMode flow="true"/>';

describe('readScorm2004Manifest: sequencing that is declared and not enforced', () => {
  it.each([
    ['flow navigation', FLOW, CONTROL_MODE],
    ['choice turned off', '<imsss:controlMode choice="false"/>', CONTROL_MODE],
    ['forward only', '<imsss:controlMode forwardOnly="true"/>', CONTROL_MODE],
    ['choice exit turned off', '<imsss:controlMode choiceExit="false"/>', CONTROL_MODE],
    [
      'current attempt objective info turned off',
      '<imsss:controlMode useCurrentAttemptObjectiveInfo="false"/>',
      CONTROL_MODE,
    ],
    ['a precondition rule', RULE, 'sequencing-rules-not-enforced'],
    ['a rollup rule', ROLLUP_RULE, ROLLUP],
    ['rollup turned off', '<imsss:rollupRules rollupObjectiveSatisfied="false"/>', ROLLUP],
    ['a rollup weight', '<imsss:rollupRules objectiveMeasureWeight="0.5"/>', ROLLUP],
    [
      'a rollup weight that is not a number',
      '<imsss:rollupRules objectiveMeasureWeight="x"/>',
      ROLLUP,
    ],
    ['an attempt limit', '<imsss:limitConditions attemptLimit="1"/>', LIMITS],
    ['a time limit', '<imsss:limitConditions attemptAbsoluteDurationLimit="PT1H"/>', LIMITS],
    [
      'an objective mapped to a shared objective',
      '<imsss:objectives><imsss:primaryObjective objectiveID="main"><imsss:mapInfo targetObjectiveID="shared.one" writeSatisfiedStatus="true"/></imsss:primaryObjective></imsss:objectives>',
      MAPS,
    ],
    [
      'a 4th edition objective map',
      '<adlseq:objectives><adlseq:objective objectiveID="main"><adlseq:mapInfo targetObjectiveID="shared.one" writeRawScore="true"/></adlseq:objective></adlseq:objectives>',
      MAPS,
    ],
    [
      'randomization',
      '<imsss:randomizationControls randomizationTiming="onEachNewAttempt" reorderChildren="true"/>',
      RANDOM,
    ],
    ['selection', '<imsss:randomizationControls selectCount="2" selectionTiming="once"/>', RANDOM],
    ['tracking turned off', '<imsss:deliveryControls tracked="false"/>', DELIVERY],
    [
      'completion set by content',
      '<imsss:deliveryControls completionSetByContent="true"/>',
      DELIVERY,
    ],
    [
      'constrained choice',
      '<adlseq:constrainedChoiceConsiderations constrainChoice="true"/>',
      'constrained-choice-not-enforced',
    ],
    [
      'rollup considerations',
      '<adlseq:rollupConsiderations requiredForSatisfied="ifAttempted"/>',
      'rollup-considerations-not-enforced',
    ],
  ])('warns about %s on an item', (_label, inner, code) => {
    const result = accepted(manifest({ item: sequencing(inner) }));
    expect(result.warnings.map((w) => w.code)).toEqual([code]);
    expect(result.warnings[0]?.identifier).toBe('item');
    expect(result.manifest.unenforcedSequencing).toEqual([code]);
  });

  it.each([
    [
      'a control mode with the default values',
      '<imsss:controlMode choice="true" choiceExit="true" flow="false" forwardOnly="false"/>',
    ],
    ['an empty control mode', '<imsss:controlMode/>'],
    ['empty sequencing rules', '<imsss:sequencingRules/>'],
    ['empty rollup rules', '<imsss:rollupRules/>'],
    [
      'rollup rules with the default values',
      '<imsss:rollupRules rollupObjectiveSatisfied="true" rollupProgressCompletion="true" objectiveMeasureWeight="1.0"/>',
    ],
    ['empty limit conditions', '<imsss:limitConditions/>'],
    [
      'delivery controls with the default values',
      '<imsss:deliveryControls tracked="true" completionSetByContent="false" objectiveSetByContent="false"/>',
    ],
    [
      'randomization with the default values',
      '<imsss:randomizationControls randomizationTiming="never" selectionTiming="never" reorderChildren="false"/>',
    ],
    [
      'constrained choice with the default values',
      '<adlseq:constrainedChoiceConsiderations preventActivation="false" constrainChoice="false"/>',
    ],
    [
      'rollup considerations with the default values',
      '<adlseq:rollupConsiderations requiredForSatisfied="always" measureSatisfactionIfActive="true"/>',
    ],
    [
      'objectives without maps',
      '<imsss:objectives><imsss:primaryObjective objectiveID="main"/><imsss:objective objectiveID="b"/></imsss:objectives>',
    ],
  ])('does not warn about %s', (_label, inner) => {
    expect(codes(manifest({ item: sequencing(inner) }))).toEqual([]);
  });

  it('warns about shared data stores, which this LMS does not provide', () => {
    const text = manifest({
      item: '<adlcp:data><adlcp:map targetID="store.one" writeSharedData="true"/></adlcp:data>',
    });
    const result = accepted(text);
    expect(result.warnings.map((w) => w.code)).toEqual(['shared-data-not-supported']);
    expect(result.manifest.unenforcedSequencing).toEqual(['shared-data-not-supported']);
  });

  it('warns about sequencing on the organization, naming the organization', () => {
    const result = accepted(manifest({ organization: sequencing(FLOW) }));
    expect(result.warnings.map((w) => [w.code, w.identifier])).toEqual([[CONTROL_MODE, 'org']]);
  });

  it('warns about sequencing on a folder item and on its children', () => {
    const text = manifest({
      organization: `<item identifier="folder"><title>Part</title>${sequencing('<imsss:controlMode forwardOnly="true"/>')}
        <item identifier="leaf" identifierref="res"><title>Leaf</title>${sequencing('<imsss:limitConditions attemptLimit="2"/>')}</item></item>`,
    });
    expect(accepted(text).warnings.map((w) => [w.code, w.identifier])).toEqual([
      [CONTROL_MODE, 'folder'],
      [LIMITS, 'leaf'],
    ]);
  });

  it('lists each feature once, in a fixed order, however many items declare it', () => {
    const rules = sequencing(`<imsss:limitConditions attemptLimit="1"/>${FLOW}`);
    const text = manifest({
      item: rules,
      organization: `<item identifier="b" identifierref="res"><title>B</title>${rules}</item>`,
    });
    expect(accepted(text).manifest.unenforcedSequencing).toEqual([CONTROL_MODE, LIMITS]);
    expect(codes(text)).toHaveLength(4);
  });

  it('keeps the list of features complete when the warning list is cut short', () => {
    const items = Array.from(
      { length: 150 },
      (_unused, n) =>
        `<item identifier="i${n}" identifierref="res"><title>T</title>${sequencing(FLOW)}</item>`,
    ).join('');
    const last = `<item identifier="last" identifierref="res"><title>T</title>${sequencing('<imsss:rollupRules rollupProgressCompletion="false"/>')}</item>`;
    const result = accepted(manifest({ organization: items + last }));
    expect(result.manifest.unenforcedSequencing).toEqual([CONTROL_MODE, ROLLUP]);
    expect(result.warnings.at(-1)?.code).toBe('too-many-problems');
  });
});

describe('readScorm2004Manifest: sequencing collection references (IDRef)', () => {
  const collection = (inner: string): string =>
    `<imsss:sequencingCollection><imsss:sequencing ID="shared">${inner}</imsss:sequencing></imsss:sequencingCollection>`;
  const primary = (measure: string): string =>
    `<imsss:objectives><imsss:primaryObjective satisfiedByMeasure="true"><imsss:minNormalizedMeasure>${measure}</imsss:minNormalizedMeasure></imsss:primaryObjective></imsss:objectives>`;

  it('applies a referenced definition to the item', () => {
    const text = manifest({
      item: sequencing('', 'IDRef="shared"'),
      extra: collection(FLOW + primary('0.7')),
    });
    expect(firstItem(text).primaryObjective?.scaledPassingScore).toBe(0.7);
    expect(accepted(text).warnings.map((w) => [w.code, w.identifier])).toEqual([
      [CONTROL_MODE, 'item'],
    ]);
  });

  it('lets a local element replace the referenced element of the same name', () => {
    const text = manifest({
      item: sequencing(primary('0.9'), 'IDRef="shared"'),
      extra: collection(`<imsss:limitConditions attemptLimit="3"/>${primary('0.5')}`),
    });
    expect(firstItem(text).primaryObjective?.scaledPassingScore).toBe(0.9);
    expect(codes(text)).toEqual([LIMITS]);
  });

  it('keeps a referenced element when the local one of the same name is in another namespace', () => {
    const shared = `<imsss:objectives><imsss:primaryObjective objectiveID="p" satisfiedByMeasure="true"><imsss:minNormalizedMeasure>0.8</imsss:minNormalizedMeasure></imsss:primaryObjective><imsss:objective objectiveID="o2"/></imsss:objectives>`;
    const local =
      '<adlseq:objectives><adlseq:objective objectiveID="p"><adlseq:mapInfo targetObjectiveID="g"/></adlseq:objective></adlseq:objectives>';
    const text = manifest({
      item: sequencing(local, 'IDRef="shared"'),
      extra: collection(shared),
    });
    expect(firstItem(text).primaryObjective?.scaledPassingScore).toBe(0.8);
    expect(firstItem(text).objectiveIds).toEqual(['p', 'o2']);
    expect(codes(text)).toEqual([MAPS]);
  });

  it('reads every sequencing element an item has, not only the first', () => {
    const text = manifest({
      item: sequencing('') + sequencing('<imsss:controlMode choice="false" flow="true"/>'),
    });
    expect(codes(text)).toEqual([CONTROL_MODE]);
    expect(accepted(text).manifest.unenforcedSequencing).toEqual([CONTROL_MODE]);
  });

  describe('at the limit of a million elements followed', () => {
    // The definition has 2002 elements: the sequencing, its objectives and 2000 of those.
    const big = `<imsss:objectives>${'<imsss:objective/>'.repeat(2000)}</imsss:objectives>`;
    const following = (count: number, last = ''): string => {
      const item = (id: string, reference: string): string =>
        `<item identifier="${id}" identifierref="res"><title>T</title>${sequencing('', `IDRef="${reference}"`)}</item>`;
      const items = Array.from({ length: count }, (_unused, n) => item(`i${n}`, 'shared'));
      return manifest({
        organization: items.join('') + (last === '' ? '' : item('last', last)),
        extra: `<imsss:sequencingCollection><imsss:sequencing ID="shared">${big}</imsss:sequencing><imsss:sequencing ID="flow">${FLOW}</imsss:sequencing></imsss:sequencingCollection>`,
      });
    };

    it(
      'reads a manifest that stays within it',
      () => {
        const { manifest: read, warnings } = accepted(following(499));
        expect(read.organizations[0]?.items).toHaveLength(500);
        expect(warnings).toEqual([]);
      },
      SLOW_MACHINE,
    );

    it(
      'refuses a manifest that goes past it',
      () => {
        expect(rejected(following(500))).toEqual(['sequencing-too-large']);
      },
      SLOW_MACHINE,
    );

    it(
      'follows no definition after that, not even a small one',
      () => {
        const codesOf = (count: number): string[] => {
          const result = readScorm2004Manifest(following(count, 'flow'));
          return (result.ok ? result.warnings : result.problems).map((p) => p.code);
        };
        // The last item declares a control mode, which is reported only when it is followed.
        expect(codesOf(499)).toEqual([CONTROL_MODE]);
        expect(codesOf(500)).toEqual(['sequencing-too-large']);
      },
      SLOW_MACHINE,
    );
  });

  it('uses the first of two shared definitions with the same ID', () => {
    const entry = (measure: string): string =>
      `<imsss:sequencing ID="shared">${primary(measure)}</imsss:sequencing>`;
    const text = manifest({
      item: sequencing('', 'IDRef="shared"'),
      extra: `<imsss:sequencingCollection>${entry('0.7')}${entry('0.2')}</imsss:sequencingCollection>`,
    });
    expect(firstItem(text).primaryObjective?.scaledPassingScore).toBe(0.7);
  });

  it('does not warn about a collection entry nothing refers to', () => {
    const text = manifest({ extra: collection(FLOW) });
    expect(codes(text)).toEqual([]);
    expect(accepted(text).manifest.unenforcedSequencing).toEqual([]);
  });

  it('warns when the reference points nowhere, and still reads the local definition', () => {
    const text = manifest({ item: sequencing(FLOW, 'IDRef="missing"') });
    expect(codes(text)).toEqual(['sequencing-reference-not-found', CONTROL_MODE]);
  });
});

describe('readScorm2004Manifest: extension elements are read from their own namespace', () => {
  const VENDOR = 'xmlns:vendor="http://example.com/xsd/vendor"';
  const withVendor = (item: string): string =>
    manifest({ item, namespaces: `${NAMESPACES} ${VENDOR}` });
  const OTHER = 'element-in-other-namespace';

  it.each([
    'controlMode',
    'sequencingRules',
    'rollupRules',
    'randomizationControls',
    'deliveryControls',
    'constrainedChoiceConsiderations',
    'rollupConsiderations',
  ])('does not report a vendor %s as sequencing', (name) => {
    const item = sequencing(`<vendor:${name}><vendor:rule/></vendor:${name}>`);
    expect(accepted(withVendor(item)).manifest.unenforcedSequencing).toEqual([]);
  });

  it('does not report a vendor mapInfo as an objective map', () => {
    const item = sequencing(
      '<imsss:objectives><imsss:primaryObjective><vendor:mapInfo/></imsss:primaryObjective></imsss:objectives>',
    );
    expect(accepted(withVendor(item)).manifest.unenforcedSequencing).toEqual([]);
  });

  it.each(['imsss', 'adlseq'])('still reports a map in %s:objectives', (prefix) => {
    const item = sequencing(
      `<${prefix}:objectives><${prefix}:objective objectiveID="a"><${prefix}:mapInfo targetObjectiveID="b"/></${prefix}:objective></${prefix}:objectives>`,
    );
    expect(accepted(withVendor(item)).manifest.unenforcedSequencing).toEqual([
      'objective-maps-not-enforced',
    ]);
  });

  // REQ_60.3 and REQ_60.4 name the ADL CP namespace element; a vendor element is not it.
  it('takes the completion threshold from adlcp, not from a vendor element before it', () => {
    const text = withVendor(
      '<vendor:completionThreshold completedByMeasure="true" minProgressMeasure="0.2"/>' +
        '<adlcp:completionThreshold completedByMeasure="true" minProgressMeasure="0.9"/>',
    );
    expect(firstItem(text).completionThreshold?.threshold).toBe(0.9);
    expect(codes(text)).toEqual([OTHER]);
  });

  it.each([
    [
      'completionThreshold',
      '<vendor:completionThreshold completedByMeasure="true" minProgressMeasure="0.2"/>',
    ],
    ['timeLimitAction', '<vendor:timeLimitAction>exit,message</vendor:timeLimitAction>'],
    ['dataFromLMS', '<vendor:dataFromLMS>theme=dark</vendor:dataFromLMS>'],
  ])('ignores a vendor %s, and warns', (_name, element) => {
    const text = withVendor(element);
    expect(firstItem(text)).toMatchObject({
      completionThreshold: null,
      timeLimitAction: null,
      dataFromLms: null,
    });
    expect(codes(text)).toEqual([OTHER]);
  });

  // REQ_74.3 and REQ_70.3 name the IMS Simple Sequencing elements.
  it('takes no passing score, objective ids or time limit from a vendor sequencing element', () => {
    const text = withVendor(
      '<vendor:sequencing><vendor:objectives><vendor:primaryObjective objectiveID="v" satisfiedByMeasure="true"><vendor:minNormalizedMeasure>0.1</vendor:minNormalizedMeasure></vendor:primaryObjective></vendor:objectives><vendor:limitConditions attemptAbsoluteDurationLimit="PT1H"/></vendor:sequencing>',
    );
    expect(firstItem(text)).toMatchObject({
      primaryObjective: null,
      objectiveIds: [],
      maxTimeAllowed: null,
    });
    expect(codes(text)).toEqual([OTHER]);
  });

  it('takes no passing score from vendor elements inside imsss:sequencing', () => {
    const text = withVendor(
      sequencing(
        '<vendor:objectives><imsss:primaryObjective objectiveID="v" satisfiedByMeasure="true"><imsss:minNormalizedMeasure>0.1</imsss:minNormalizedMeasure></imsss:primaryObjective></vendor:objectives>' +
          '<imsss:objectives><imsss:primaryObjective objectiveID="p" satisfiedByMeasure="true"><vendor:minNormalizedMeasure>0.2</vendor:minNormalizedMeasure><imsss:minNormalizedMeasure>0.7</imsss:minNormalizedMeasure></imsss:primaryObjective></imsss:objectives>',
      ),
    );
    expect(firstItem(text).primaryObjective?.scaledPassingScore).toBe(0.7);
    expect(firstItem(text).objectiveIds).toEqual(['p']);
  });

  it('hides no LMS control a vendor element names', () => {
    const text = withVendor(
      '<adlnav:presentation><adlnav:navigationInterface><vendor:hideLMSUI>continue</vendor:hideLMSUI></adlnav:navigationInterface></adlnav:presentation>',
    );
    expect(firstItem(text).hideLmsUi).toEqual([]);
    expect(codes(text)).toEqual([OTHER]);
  });

  it('takes no time limit from vendor limit conditions inside imsss:sequencing', () => {
    const text = withVendor(
      sequencing('<vendor:limitConditions attemptAbsoluteDurationLimit="PT1H"/>'),
    );
    expect(firstItem(text).maxTimeAllowed).toBeNull();
  });

  it.each([
    [
      'presentation',
      '<vendor:presentation><adlnav:navigationInterface><adlnav:hideLMSUI>continue</adlnav:hideLMSUI></adlnav:navigationInterface></vendor:presentation>',
    ],
    [
      'navigationInterface',
      '<adlnav:presentation><vendor:navigationInterface><adlnav:hideLMSUI>continue</adlnav:hideLMSUI></vendor:navigationInterface></adlnav:presentation>',
    ],
  ])('hides no LMS control under a vendor %s', (_name, item) => {
    expect(firstItem(withVendor(item)).hideLmsUi).toEqual([]);
  });

  it('takes no objective id from a vendor objective inside imsss:objectives', () => {
    const text = withVendor(
      sequencing(
        '<imsss:objectives><imsss:primaryObjective objectiveID="p"/><vendor:objective objectiveID="v"/><imsss:objective objectiveID="b"/></imsss:objectives>',
      ),
    );
    expect(firstItem(text).objectiveIds).toEqual(['p', 'b']);
  });

  const PASSING =
    '<imsss:objectives><imsss:primaryObjective satisfiedByMeasure="true"><imsss:minNormalizedMeasure>0.7</imsss:minNormalizedMeasure></imsss:primaryObjective></imsss:objectives>';

  it.each([
    [
      'collection',
      `<vendor:sequencingCollection><imsss:sequencing ID="shared">${PASSING}</imsss:sequencing></vendor:sequencingCollection>`,
    ],
    [
      'sequencing in the collection',
      `<imsss:sequencingCollection><vendor:sequencing ID="shared">${PASSING}</vendor:sequencing></imsss:sequencingCollection>`,
    ],
  ])('follows no reference into a vendor %s', (_name, extra) => {
    const text = manifest({
      namespaces: `${NAMESPACES} ${VENDOR}`,
      item: sequencing('', 'IDRef="shared"'),
      extra,
    });
    expect(firstItem(text).primaryObjective).toBeNull();
    expect(codes(text)).toEqual([OTHER, 'sequencing-reference-not-found']);
  });

  it.each([
    ['data', '<vendor:data><adlcp:map targetID="store.one"/></vendor:data>'],
    ['map', '<adlcp:data><vendor:map targetID="store.one"/></adlcp:data>'],
  ])('does not take a vendor %s for a shared data store', (_name, item) => {
    expect(codes(withVendor(item))).toEqual([OTHER]);
  });

  it('reads the ADL elements whatever prefix the package binds to the namespace', () => {
    const text = manifest({
      namespaces: `${NAMESPACES} xmlns:cp="http://www.adlnet.org/xsd/adlcp_v1p3"`,
      item: '<cp:timeLimitAction>exit,message</cp:timeLimitAction>',
    });
    expect(firstItem(text).timeLimitAction).toBe('exit,message');
    expect(codes(text)).toEqual([]);
  });
});

// The adlcp, imsss and adlseq schemas give these attributes no namespace, except adlcp:scormType.
describe('readScorm2004Manifest: attributes in a vendor namespace change nothing', () => {
  const VENDOR = `${NAMESPACES} xmlns:v="http://example.com/xsd/vendor"`;
  const text = manifest({
    namespaces: VENDOR,
    item:
      '<adlcp:completionThreshold completedByMeasure="true"/>' +
      sequencing(
        '<imsss:controlMode/><imsss:rollupRules/><imsss:limitConditions/>' +
          '<imsss:objectives><imsss:primaryObjective><imsss:minNormalizedMeasure>0.5</imsss:minNormalizedMeasure></imsss:primaryObjective></imsss:objectives>' +
          '<adlseq:rollupConsiderations/>',
      ),
    extra:
      '<imsss:sequencingCollection><imsss:sequencing ID="shared"><imsss:deliveryControls tracked="false"/></imsss:sequencing></imsss:sequencingCollection>',
    resources: RESOURCES.replace('</resources>', '<resource identifier="other"/></resources>'),
  });

  // REQ_60.3, REQ_60.4, REQ_70.3, REQ_72.3.3.1 and REQ_74.3 name attributes of the standard.
  it.each([
    ['minProgressMeasure', 'adlcp:completionThreshold', 'v:minProgressMeasure="0.2"'],
    ['progressWeight', 'adlcp:completionThreshold', 'v:progressWeight="0.2"'],
    ['satisfiedByMeasure', 'imsss:primaryObjective', 'v:satisfiedByMeasure="true"'],
    ['objectiveID', 'imsss:primaryObjective', 'v:objectiveID="theirs"'],
    ['limit', 'imsss:limitConditions', 'v:attemptAbsoluteDurationLimit="PT1H"'],
    ['IDRef', 'imsss:sequencing', 'v:IDRef="shared"'],
    ['control mode', 'imsss:controlMode', 'v:flow="true"'],
    ['unknown', 'imsss:rollupRules', 'v:note="reviewed"'],
    ['rollup consideration', 'adlseq:rollupConsiderations', 'v:requiredForSatisfied="never"'],
    ['scormType', 'resource identifier="other"', 'v:scormType="sco"'],
  ])('ignores a vendor %s', (_name, tag, attributes) => {
    const extended = text.replace(`<${tag}`, `<${tag} ${attributes}`);
    expect(extended).not.toBe(text);
    expect(accepted(extended)).toEqual(accepted(text));
  });

  it('ignores a vendor completedByMeasure', () => {
    const extended = text.replace('completedByMeasure', 'v:completedByMeasure');
    expect(firstItem(extended).completionThreshold).toMatchObject({
      threshold: null,
      completedByMeasure: false,
    });
  });

  it('finds no shared sequencing by a vendor ID', () => {
    const referring = text.replace('<imsss:sequencing ', '<imsss:sequencing IDRef="shared" ');
    expect(codes(referring)).toContain('delivery-controls-not-enforced');
    const renamed = referring.replace(' ID="shared"', ' v:ID="shared"');
    expect(codes(renamed)).toContain('sequencing-reference-not-found');
    expect(codes(renamed)).not.toContain('delivery-controls-not-enforced');
  });

  it('still reads the attributes of the standard next to vendor ones', () => {
    const both = text.replace(
      'completedByMeasure="true"',
      'v:minProgressMeasure="0.2" completedByMeasure="true" minProgressMeasure="0.8"',
    );
    expect(firstItem(both).completionThreshold?.threshold).toBe(0.8);
  });

  it('still reports a control mode next to a vendor attribute', () => {
    const both = text.replace(
      '<imsss:controlMode',
      '<imsss:controlMode v:flow="false" flow="true"',
    );
    expect(codes(both)).toContain('control-mode-not-enforced');
  });
});
