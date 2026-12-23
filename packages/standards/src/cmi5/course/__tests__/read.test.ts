import { describe, expect, it } from 'vitest';
import { readCmi5CourseStructure } from '../read.js';
import {
  type Cmi5Au,
  type Cmi5Course,
  type Cmi5CourseProblem,
  type ReadCmi5CourseOptions,
} from '../types.js';

const NS = 'xmlns="https://w3id.org/xapi/profiles/cmi5/v1/CourseStructure.xsd"';
const BASE = 'https://courses.example.org/cmi5/sample';
const TEXT = (value: string): string => `<langstring lang="en">${value}</langstring>`;
const TITLES = `<title>${TEXT('Title')}</title><description>${TEXT('Description')}</description>`;
const COURSE = `<course id="${BASE}">${TITLES}</course>`;

function au(attributes = '', inner = '<url>index.html</url>', id = `${BASE}/aus/one`): string {
  return `<au id="${id}" ${attributes}>${TITLES}${inner}</au>`;
}

function structure(body: string = au(), options: { root?: string; course?: string } = {}): string {
  return `<courseStructure ${options.root ?? NS}>${options.course ?? COURSE}${body}</courseStructure>`;
}

function accepted(
  xml: string,
  options?: ReadCmi5CourseOptions,
): { course: Cmi5Course; warnings: Cmi5CourseProblem[] } {
  const result = readCmi5CourseStructure(xml, options);
  if (!result.ok) {
    throw new Error(
      `expected the course structure to be accepted: ${JSON.stringify(result.problems)}`,
    );
  }
  return result;
}

function firstAu(xml: string, options?: ReadCmi5CourseOptions): Cmi5Au {
  const [first] = accepted(xml, options).course.aus;
  if (first === undefined) {
    throw new Error('expected an AU');
  }
  return first;
}

function warnings(xml: string, options?: ReadCmi5CourseOptions): string[] {
  return accepted(xml, options).warnings.map((warning) => warning.code);
}

function errors(xml: string, options?: ReadCmi5CourseOptions): string[] {
  const result = readCmi5CourseStructure(xml, options);
  if (result.ok) {
    throw new Error('expected the course structure to be refused');
  }
  return result.problems
    .filter((problem) => problem.severity === 'error')
    .map((problem) => problem.code);
}

describe('readCmi5CourseStructure: hostile input (same limits as the SCORM manifest reader)', () => {
  it('refuses a document type declaration, so no entity can be defined', () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE courseStructure [<!ENTITY a "aaaa">]>${structure()}`;
    expect(errors(xml)).toEqual(['doctype-not-allowed']);
  });

  it('refuses entity references other than the five predefined ones', () => {
    expect(errors(structure(au('', '<url>&ext;</url>')))).toEqual(['invalid-xml']);
  });

  it('refuses a document longer than the limit', () => {
    expect(errors(structure(), { maxLength: 100 })).toEqual(['too-large']);
  });

  it('refuses elements nested deeper than the limit', () => {
    let blocks = au();
    for (let depth = 0; depth < 70; depth += 1) {
      blocks = `<block id="${BASE}/blocks/${depth}">${TITLES}${blocks}</block>`;
    }
    expect(errors(structure(blocks))).toEqual(['too-deep']);
  });

  it('refuses text that is not XML', () => {
    expect(errors('{"courseStructure": {}}')).toEqual(['invalid-xml']);
    expect(errors(`${structure()}<extra/>`)).toEqual(['invalid-xml']);
  });

  it('reads more than 1000 AUs (6.1)', () => {
    const aus = Array.from({ length: 1001 }, (_, index) =>
      au('', '<url>a.html</url>', `${BASE}/aus/${index}`),
    ).join('');
    expect(accepted(structure(aus)).course.aus).toHaveLength(1001);
  });
});

describe('readCmi5CourseStructure: the root and the course (13.1, 13.1.1)', () => {
  it('refuses another root element', () => {
    expect(errors(`<manifest ${NS}/>`)).toEqual(['not-a-course-structure']);
  });

  it('refuses a root in another namespace, and warns when there is none', () => {
    expect(
      errors(structure(au(), { root: 'xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"' })),
    ).toEqual(['wrong-namespace']);
    expect(warnings(structure(au(), { root: '' }))).toEqual(['namespace-missing']);
  });

  it('accepts the namespace under any prefix', () => {
    const xml = `<c:courseStructure xmlns:c="https://w3id.org/xapi/profiles/cmi5/v1/CourseStructure.xsd"><c:course id="${BASE}"><c:title><c:langstring>T</c:langstring></c:title><c:description><c:langstring>D</c:langstring></c:description></c:course><c:au id="${BASE}/au"><c:title><c:langstring>T</c:langstring></c:title><c:description><c:langstring>D</c:langstring></c:description><c:url>a.html</c:url></c:au></c:courseStructure>`;
    expect(accepted(xml).course.aus[0]?.id).toBe(`${BASE}/au`);
  });

  it('refuses a structure without a course element', () => {
    expect(errors(structure(au(), { course: '' }))).toContain('missing-course');
  });

  it('refuses a course, block, AU or objective without an id, or with one that is not an IRI', () => {
    expect(errors(structure(au(), { course: `<course>${TITLES}</course>` }))).toContain(
      'missing-id',
    );
    expect(errors(structure(au(), { course: `<course id="sample">${TITLES}</course>` }))).toContain(
      'invalid-id',
    );
    expect(errors(structure(au('', '<url>a.html</url>', '')))).toContain('missing-id');
    expect(errors(structure(au('', '<url>a.html</url>', 'aus/one')))).toContain('invalid-id');
    expect(errors(structure(`<block>${TITLES}${au()}</block>`))).toContain('missing-id');
    expect(
      errors(structure(`<objectives><objective>${TITLES}</objective></objectives>${au()}`)),
    ).toContain('missing-id');
  });

  it('refuses a title or description that is missing or has no langstring (13.1.1)', () => {
    expect(
      errors(
        structure(au(), {
          course: `<course id="${BASE}"><description>${TEXT('d')}</description></course>`,
        }),
      ),
    ).toContain('missing-title');
    expect(
      errors(
        structure(au(), {
          course: `<course id="${BASE}"><title></title><description>${TEXT('d')}</description></course>`,
        }),
      ),
    ).toContain('missing-title');
    expect(
      errors(
        structure(au(), { course: `<course id="${BASE}"><title>${TEXT('t')}</title></course>` }),
      ),
    ).toContain('missing-description');
    expect(
      errors(structure(`<au id="${BASE}/au"><title>${TEXT('t')}</title><url>a.html</url></au>`)),
    ).toContain('missing-description');
  });

  it('keeps langstrings without lang and trims white space (13.1)', () => {
    const course = `<course id="  ${BASE}  "><title><langstring>  Plain  </langstring></title><description><langstring lang=" de ">Text</langstring></description></course>`;
    const read = accepted(structure(au(), { course })).course;
    expect(read.id).toBe(BASE);
    expect(read.title).toEqual([{ lang: null, text: 'Plain' }]);
    expect(read.description).toEqual([{ lang: 'de', text: 'Text' }]);
  });
});

describe('readCmi5CourseStructure: AUs and blocks (13.1.2, 13.1.4)', () => {
  it('refuses a structure without any AU', () => {
    expect(errors(structure(''))).toEqual(['no-au']);
  });

  it('refuses a block without an AU or block in it (XSD: choice minOccurs 1)', () => {
    expect(errors(structure(`${au()}<block id="${BASE}/blocks/empty">${TITLES}</block>`))).toEqual([
      'empty-block',
    ]);
  });

  it('refuses ids used twice among blocks, AUs and objectives', () => {
    expect(errors(structure(au() + au()))).toEqual(['duplicate-id']);
    expect(
      errors(
        structure(
          `<block id="${BASE}/aus/one">${TITLES}${au('', '<url>a.html</url>', `${BASE}/aus/two`)}</block>${au()}`,
        ),
      ),
    ).toEqual(['duplicate-id']);
    const objectives = `<objectives><objective id="${BASE}/aus/one">${TITLES}</objective></objectives>`;
    expect(errors(structure(objectives + au()))).toEqual(['duplicate-id']);
  });

  it('warns when the course id is also an AU id (13.1.1 only asks the course id to be globally unique)', () => {
    expect(warnings(structure(au('', '<url>a.html</url>', BASE)))).toEqual(['course-id-reused']);
  });

  it('defaults moveOn to NotApplicable and launchMethod to AnyWindow (XSD defaults)', () => {
    expect(firstAu(structure())).toMatchObject({
      moveOn: 'NotApplicable',
      launchMethod: 'AnyWindow',
      masteryScore: null,
    });
  });

  it('reads every moveOn and launchMethod value, trimmed, and refuses others in any other case (XSD enumerations)', () => {
    for (const moveOn of [
      'NotApplicable',
      'Passed',
      'Completed',
      'CompletedAndPassed',
      'CompletedOrPassed',
    ]) {
      expect(firstAu(structure(au(`moveOn=" ${moveOn} "`))).moveOn).toBe(moveOn);
    }
    expect(firstAu(structure(au('launchMethod="OwnWindow"'))).launchMethod).toBe('OwnWindow');
    expect(errors(structure(au('moveOn="passed"')))).toEqual(['invalid-move-on']);
    expect(errors(structure(au('moveOn=""')))).toEqual(['invalid-move-on']);
    expect(errors(structure(au('launchMethod="NewWindow"')))).toEqual(['invalid-launch-method']);
  });

  it('reads masteryScore as an xs:decimal between 0 and 1 (13.1.4, XSD)', () => {
    for (const [written, value] of [
      ['0', 0],
      ['1', 1],
      ['1.0', 1],
      ['.75', 0.75],
      ['+0.5', 0.5],
      ['0.8000', 0.8],
    ] as const) {
      expect(firstAu(structure(au(`masteryScore="${written}"`))).masteryScore).toBe(value);
    }
    for (const written of ['1.01', '-0.1', '0x1', '1e-1', 'Infinity', 'NaN', '', '.', 'half']) {
      expect(errors(structure(au(`masteryScore="${written}"`))), written).toEqual([
        'invalid-mastery-score',
      ]);
    }
  });

  it('warns when masteryScore has more than four decimals, and keeps the value (10.2.4; the XSD allows it)', () => {
    const xml = structure(au('masteryScore="0.12345"'));
    expect(warnings(xml)).toEqual(['mastery-score-precision']);
    expect(firstAu(xml).masteryScore).toBe(0.12345);
  });

  it('keeps activityType as any string (XSD: xs:string)', () => {
    expect(firstAu(structure(au('activityType="quiz"'))).activityType).toBe('quiz');
  });

  it('reads attributes by their exact name: a prefixed one is an extension, not the cmi5 attribute', () => {
    const xml = structure(au('xmlns:x="https://x.example.org/ext" x:moveOn="Passed"'));
    expect(firstAu(xml).moveOn).toBe('NotApplicable');
    expect(warnings(xml)).toEqual(['extension-ignored']);
  });

  it('warns about unknown elements and unqualified attributes in the cmi5 namespace', () => {
    expect(warnings(structure(au('', '<url>a.html</url><duration>PT1H</duration>')))).toEqual([
      'unknown-element',
    ]);
    expect(warnings(structure(au('colour="red"')))).toEqual(['unknown-attribute']);
  });

  it('reads launchParameters and entitlementKey as text, CDATA included', () => {
    const inner =
      '<url>a.html</url><launchParameters><![CDATA[{"a":"<b>"}]]></launchParameters><entitlementKey> k-1 </entitlementKey>';
    expect(firstAu(structure(au('', inner)))).toMatchObject({
      launchParameters: '{"a":"<b>"}',
      entitlementKey: 'k-1',
    });
  });

  it('warns about an objective reference to an objective that is not declared (13.1.3)', () => {
    const inner = `<objectives><objective idref="${BASE}/objectives/missing"/></objectives><url>a.html</url>`;
    expect(warnings(structure(au('', inner)))).toEqual(['unknown-objective']);
  });
});

describe('readCmi5CourseStructure: AU urls (13.1.4, 14.1, 14.2, 8.1)', () => {
  const withUrl = (url: string): string => structure(au('', `<url>${url}</url>`));

  it('refuses an AU without a url', () => {
    expect(errors(structure(au('', '')))).toEqual(['missing-url']);
    expect(errors(withUrl('   '))).toEqual(['missing-url']);
  });

  it('resolves a relative url inside the package and keeps its query and fragment', () => {
    expect(firstAu(withUrl('./a/../b/start.html?x=1#top')).location).toEqual({
      kind: 'package',
      href: 'b/start.html?x=1#top',
    });
  });

  it('refuses relative urls that leave the package or hide a path (same rules as SCORM hrefs)', () => {
    for (const url of [
      '../outside.html',
      'a/../../outside.html',
      '/absolute/start.html',
      '%2e%2e/x.html',
      'a\\b.html',
      '//cdn.example.net/x.html',
    ]) {
      expect(errors(withUrl(url)), url).toEqual(['unsafe-url']);
    }
  });

  it('accepts absolute http and https urls with a warning: the content is not in the package', () => {
    expect(firstAu(withUrl('https://content.example.net/au/start')).location).toEqual({
      kind: 'external',
      url: 'https://content.example.net/au/start',
    });
    expect(warnings(withUrl('http://content.example.net/au/start'))).toEqual(['external-url']);
  });

  it('refuses scripts, data and local files as urls', () => {
    for (const url of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,x',
      'file:///etc/passwd',
      'vbscript:x',
      'https:///no-host',
    ]) {
      expect(errors(withUrl(url)), url).toEqual(['unsafe-url']);
    }
  });

  it('keeps an AU with an application scheme as not launchable, and refuses the package when no AU can be launched', () => {
    const xml = structure(
      au('', '<url>a.html</url>') + au('', '<url>viewer://course/start</url>', `${BASE}/aus/two`),
    );
    const result = accepted(xml);
    expect(result.warnings.map((warning) => warning.code)).toEqual(['unsupported-url-scheme']);
    expect(result.course.aus[1]).toMatchObject({
      launchable: false,
      location: { kind: 'unsupported', url: 'viewer://course/start' },
    });
    expect(errors(withUrl('viewer://course/start'))).toEqual(['no-launchable-au']);
  });

  it('refuses a relative url in a course structure uploaded without a package (14.2)', () => {
    expect(errors(withUrl('index.html'), { packaged: false })).toEqual([
      'relative-url-without-package',
    ]);
    expect(
      firstAu(withUrl('https://content.example.net/a'), { packaged: false }).location.kind,
    ).toBe('external');
  });

  it('refuses an AU query that uses a cmi5 launch parameter name (8.1)', () => {
    for (const name of [
      'endpoint',
      'fetch',
      'actor',
      'registration',
      'activityId',
      'activity%49d',
    ]) {
      expect(errors(withUrl(`index.html?${name}=x`)), name).toEqual(['launch-parameter-collision']);
    }
    expect(firstAu(withUrl('index.html?activityid=x&amp;mode=a')).location).toEqual({
      kind: 'package',
      href: 'index.html?activityid=x&mode=a',
    });
  });
});

describe('readCmi5CourseStructure: problems', () => {
  it('names the element a problem is about and caps the list', () => {
    const aus = Array.from({ length: 150 }, (_, index) =>
      au('moveOn="bad"', '<url>a.html</url>', `${BASE}/aus/${index}`),
    ).join('');
    const result = readCmi5CourseStructure(structure(aus));
    expect(result.ok).toBe(false);
    const problems = result.ok ? [] : result.problems;
    expect(problems[0]).toMatchObject({
      severity: 'error',
      code: 'invalid-move-on',
      identifier: `${BASE}/aus/0`,
    });
    expect(problems.at(-1)?.code).toBe('too-many-problems');
  });
});

describe('readCmi5CourseStructure: what is read and what is passed over', () => {
  it('reads no AU from another namespace (13.1.5)', () => {
    const foreign =
      '<v:au xmlns:v="https://vendor.example.org/x" id="https://vendor.example.org/1"/>';
    const xml = structure(`${au()}${foreign}`);
    expect(accepted(xml).course.aus).toHaveLength(1);
    expect(warnings(xml)).toEqual(['extension-ignored']);
  });

  it('reports each missing id once, never as a duplicate of the other', () => {
    const missing = `<au>${TITLES}<url>index.html</url></au>`;
    expect(errors(structure(`${missing}${missing}`))).toEqual(['missing-id', 'missing-id']);
  });

  it('warns about an unknown element inside a title', () => {
    const titled = COURSE.replace('<title>', '<title><note>x</note>');
    expect(warnings(structure(au(), { course: titled }))).toEqual(['unknown-element']);
  });

  it('sees no query, so no collision, in a file name such as fetch=1.html (8.1)', () => {
    expect(warnings(structure(au('', '<url>fetch=1.html</url>')))).toEqual([]);
  });

  it('reads an empty entitlementKey as none, and keeps empty launchParameters (13.1.4)', () => {
    const inner = '<url>index.html</url><launchParameters/><entitlementKey></entitlementKey>';
    expect(firstAu(structure(au('', inner)))).toMatchObject({
      entitlementKey: null,
      launchParameters: '',
    });
  });
});
