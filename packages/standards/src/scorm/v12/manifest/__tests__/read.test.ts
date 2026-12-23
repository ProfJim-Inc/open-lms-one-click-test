import { describe, expect, it } from 'vitest';
import { launchableItems, readScorm12Manifest } from '../read.js';
import { type ManifestProblem, type Scorm12Item, type Scorm12Manifest } from '../types.js';

const NS_12 =
  'xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"';
const METADATA_12 =
  '<metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>';
const ONE_ITEM =
  '<organizations default="org"><organization identifier="org"><title>Course</title>' +
  '<item identifier="item" identifierref="res"><title>Lesson</title></item>' +
  '</organization></organizations>';
const ONE_RESOURCE =
  '<resources><resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="index.html"/></resources>';

interface Parts {
  root?: string;
  metadata?: string;
  organizations?: string;
  resources?: string;
  extra?: string;
}

function xml(parts: Parts = {}): string {
  return (
    `<manifest identifier="pkg" ${parts.root ?? NS_12}>` +
    (parts.metadata ?? METADATA_12) +
    (parts.organizations ?? ONE_ITEM) +
    (parts.resources ?? ONE_RESOURCE) +
    (parts.extra ?? '') +
    '</manifest>'
  );
}

function withItem(itemXml: string): string {
  return xml({
    organizations: `<organizations default="org"><organization identifier="org"><title>Course</title>${itemXml}</organization></organizations>`,
  });
}

function withResources(resourcesXml: string): string {
  return xml({ resources: `<resources>${resourcesXml}</resources>` });
}

function accepted(text: string): { manifest: Scorm12Manifest; warnings: ManifestProblem[] } {
  const result = readScorm12Manifest(text);
  if (!result.ok) {
    throw new Error(`expected the manifest to be accepted: ${JSON.stringify(result.problems)}`);
  }
  return result;
}

function warningCodes(text: string): string[] {
  return accepted(text).warnings.map((warning) => warning.code);
}

function rejected(text: string): ManifestProblem[] {
  const result = readScorm12Manifest(text);
  if (result.ok) {
    throw new Error('expected the manifest to be rejected');
  }
  return result.problems;
}

function errorCodes(text: string): string[] {
  return rejected(text)
    .filter((problem) => problem.severity === 'error')
    .map((problem) => problem.code);
}

function firstItem(text: string): Scorm12Item {
  const [item] = accepted(text).manifest.organizations[0]?.items ?? [];
  if (item === undefined) {
    throw new Error('expected an item');
  }
  return item;
}

describe('schema and version', () => {
  it('accepts ADL SCORM 1.2', () => {
    const { manifest, warnings } = accepted(xml());
    expect(manifest.schema).toBe('ADL SCORM');
    expect(manifest.schemaVersion).toBe('1.2');
    expect(warnings).toEqual([]);
  });

  it('tolerates white space and case in the schema name', () => {
    const text = xml({
      metadata:
        '<metadata><schema> adl scorm </schema><schemaversion> 1.2 </schemaversion></metadata>',
    });
    expect(accepted(text).manifest.schemaVersion).toBe('1.2');
  });

  it.each(['CAM 1.3', '2004 3rd Edition', '2004 4th Edition', '1.3', '1.1', '1.2.1', '12'])(
    'rejects schemaversion %s and says which version it found',
    (version) => {
      const problems = rejected(
        xml({
          metadata: `<metadata><schema>ADL SCORM</schema><schemaversion>${version}</schemaversion></metadata>`,
        }),
      );
      expect(problems.map((p) => p.code)).toEqual(['unsupported-schema-version']);
      expect(problems[0]?.message).toContain(version);
      expect(problems[0]?.message).toContain('1.2');
    },
  );

  it('rejects a schema that is not ADL SCORM', () => {
    const text = xml({
      metadata:
        '<metadata><schema>IMS Content</schema><schemaversion>1.2</schemaversion></metadata>',
    });
    expect(errorCodes(text)).toEqual(['unsupported-schema']);
  });

  it('accepts a manifest with no metadata but warns that 1.2 was assumed', () => {
    expect(warningCodes(xml({ metadata: '' }))).toEqual(['schema-version-missing']);
    expect(warningCodes(xml({ metadata: '<metadata/>' }))).toEqual(['schema-version-missing']);
    const { manifest } = accepted(xml({ metadata: '' }));
    expect(manifest.schema).toBeNull();
    expect(manifest.schemaVersion).toBeNull();
  });

  it.each([
    [
      'adlcp_v1p3',
      'xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"',
    ],
    ['adlseq', `${NS_12} xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3"`],
    ['adlnav', `${NS_12} xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3"`],
    ['imsss', `${NS_12} xmlns:imsss="http://www.imsglobal.org/xsd/imsss"`],
  ])(
    'rejects a manifest without schemaversion that declares the SCORM 2004 namespace %s',
    (_n, root) => {
      expect(errorCodes(xml({ metadata: '', root }))).toEqual(['unsupported-schema-version']);
    },
  );

  it('finds a SCORM 2004 namespace that is declared below the root element', () => {
    const text = xml({
      metadata: '',
      resources:
        '<resources><resource xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3" identifier="res" type="webcontent" adlcp:scormType="sco" href="index.html"/></resources>',
    });
    expect(errorCodes(text)).toEqual(['unsupported-schema-version']);
  });

  it('rejects a root element that is not manifest', () => {
    expect(errorCodes('<package identifier="x"/>')).toEqual(['not-a-manifest']);
    expect(errorCodes('<html><body/></html>')).toEqual(['not-a-manifest']);
  });

  it('reads the manifest identifier and version', () => {
    const { manifest } = accepted(xml({ root: `${NS_12} version="3.4"` }));
    expect(manifest.identifier).toBe('pkg');
    expect(manifest.version).toBe('3.4');
    expect(accepted(xml()).manifest.version).toBeNull();
  });

  it('rejects a manifest with no identifier', () => {
    const text = `<manifest ${NS_12}>${METADATA_12}${ONE_ITEM}${ONE_RESOURCE}</manifest>`;
    expect(errorCodes(text)).toEqual(['missing-identifier']);
  });
});

describe('organizations', () => {
  const two = (attributes: string): string =>
    xml({
      organizations:
        `<organizations ${attributes}>` +
        '<organization identifier="first"><title>First</title><item identifier="i1" identifierref="res"><title>One</title></item></organization>' +
        '<organization identifier="second"><title>Second</title><item identifier="i2" identifierref="res"><title>Two</title></item></organization>' +
        '</organizations>',
    });

  it('uses the organization named by default', () => {
    const { manifest, warnings } = accepted(two('default="second"'));
    expect(manifest.defaultOrganizationId).toBe('second');
    expect(warnings).toEqual([]);
  });

  it('falls back to the first organization when default is missing, and warns', () => {
    const { manifest, warnings } = accepted(two(''));
    expect(manifest.defaultOrganizationId).toBe('first');
    expect(warnings.map((w) => w.code)).toEqual(['default-organization-missing']);
  });

  it('falls back to the first organization when default is empty', () => {
    expect(warningCodes(two('default=""'))).toEqual(['default-organization-missing']);
  });

  it('falls back to the first organization when default points nowhere, and warns', () => {
    const { manifest, warnings } = accepted(two('default="ghost"'));
    expect(manifest.defaultOrganizationId).toBe('first');
    expect(warnings.map((w) => w.code)).toEqual(['default-organization-not-found']);
    expect(warnings[0]?.identifier).toBe('ghost');
  });

  it('does not match default against an item or resource identifier', () => {
    expect(warningCodes(two('default="res"'))).toEqual(['default-organization-not-found']);
  });

  it.each([
    ['no organizations element', ''],
    ['an empty organizations element', '<organizations/>'],
    [
      'an organizations element with only a default',
      '<organizations default="org"></organizations>',
    ],
  ])('rejects a package with %s', (_label, organizations) => {
    expect(errorCodes(xml({ organizations }))).toEqual(['no-organization']);
  });

  it('reads the organization title and warns when it is missing', () => {
    expect(accepted(xml()).manifest.organizations[0]?.title).toBe('Course');
    const text = xml({
      organizations:
        '<organizations default="org"><organization identifier="org"><item identifier="item" identifierref="res"><title>L</title></item></organization></organizations>',
    });
    expect(warningCodes(text)).toEqual(['missing-title']);
    expect(accepted(text).manifest.organizations[0]?.title).toBe('');
  });

  it('rejects an organization with no identifier', () => {
    const text = xml({
      organizations:
        '<organizations><organization><title>C</title><item identifier="item" identifierref="res"><title>L</title></item></organization></organizations>',
    });
    expect(errorCodes(text)).toContain('missing-identifier');
  });
});

describe('items', () => {
  it('reads the title and warns when it is missing', () => {
    expect(firstItem(xml()).title).toBe('Lesson');
    const text = withItem('<item identifier="item" identifierref="res"/>');
    expect(warningCodes(text)).toEqual(['missing-title']);
    expect(firstItem(text).title).toBe('');
  });

  it('collapses line breaks and runs of spaces inside a title', () => {
    const text = withItem(
      '<item identifier="item" identifierref="res"><title>\n   Lesson\n      one  </title></item>',
    );
    expect(firstItem(text).title).toBe('Lesson one');
  });

  it('defaults isvisible to true and reads false in any case', () => {
    expect(firstItem(xml()).isVisible).toBe(true);
    const hidden = (value: string): boolean =>
      firstItem(
        withItem(
          `<item identifier="item" identifierref="res" isvisible="${value}"><title>L</title></item>`,
        ),
      ).isVisible;
    expect(hidden('false')).toBe(false);
    expect(hidden('FALSE')).toBe(false);
    expect(hidden('0')).toBe(false);
    expect(hidden('true')).toBe(true);
    expect(hidden('anything')).toBe(true);
  });

  it('rejects an item with no identifier', () => {
    expect(errorCodes(withItem('<item identifierref="res"><title>L</title></item>'))).toContain(
      'missing-identifier',
    );
  });

  it('rejects an item that points at a missing resource and names both', () => {
    const problems = rejected(
      withItem('<item identifier="item" identifierref="ghost"><title>L</title></item>'),
    );
    const missing = problems.find((p) => p.code === 'missing-resource');
    expect(missing?.identifier).toBe('item');
    expect(missing?.message).toContain('ghost');
  });

  it('does not treat an organization or item identifier as a resource', () => {
    expect(
      errorCodes(withItem('<item identifier="item" identifierref="org"><title>L</title></item>')),
    ).toContain('missing-resource');
  });

  it('treats an empty identifierref as no resource', () => {
    const text = withItem(
      '<item identifier="folder" identifierref=""><title>F</title><item identifier="item" identifierref="res"><title>L</title></item></item>',
    );
    expect(firstItem(text)).toMatchObject({ resourceId: null, launchHref: null });
  });

  it('allows an item that launches a resource and also has children', () => {
    const text = withItem(
      '<item identifier="parent" identifierref="res"><title>P</title><item identifier="kid" identifierref="res"><title>K</title></item></item>',
    );
    const parent = firstItem(text);
    expect(parent.launchHref).toBe('index.html');
    expect(parent.children[0]?.launchHref).toBe('index.html');
  });

  it('rejects a package whose default organization has nothing to launch', () => {
    expect(errorCodes(withItem('<item identifier="folder"><title>Empty</title></item>'))).toEqual([
      'no-launchable-item',
    ]);
    expect(errorCodes(withItem(''))).toEqual(['no-launchable-item']);
  });

  it('rejects when only a non-default organization has something to launch', () => {
    const text = xml({
      organizations:
        '<organizations default="empty">' +
        '<organization identifier="empty"><title>E</title><item identifier="folder"><title>F</title></item></organization>' +
        '<organization identifier="full"><title>F</title><item identifier="item" identifierref="res"><title>L</title></item></organization>' +
        '</organizations>',
    });
    expect(errorCodes(text)).toEqual(['no-launchable-item']);
  });

  it('warns and does not launch an item whose resource has no href', () => {
    const text = withItem(
      '<item identifier="broken" identifierref="nohref"><title>B</title></item><item identifier="item" identifierref="res"><title>L</title></item>',
    ).replace(
      '<resources>',
      '<resources><resource identifier="nohref" type="webcontent" adlcp:scormtype="sco"/>',
    );
    const { manifest, warnings } = accepted(text);
    expect(warnings.map((w) => [w.code, w.identifier])).toEqual([
      ['resource-without-href', 'broken'],
    ]);
    expect(manifest.organizations[0]?.items[0]).toMatchObject({
      resourceId: 'nohref',
      scormType: 'sco',
      launchHref: null,
    });
  });

  it('lists launchable items depth first in document order', () => {
    const text = withItem(
      '<item identifier="a"><title>A</title>' +
        '<item identifier="a1" identifierref="res"><title>A1</title></item>' +
        '<item identifier="a2"><title>A2</title><item identifier="a2x" identifierref="res"><title>A2x</title></item></item>' +
        '</item>' +
        '<item identifier="b" identifierref="res"><title>B</title></item>',
    );
    const [organization] = accepted(text).manifest.organizations;
    expect(organization && launchableItems(organization).map((i) => i.identifier)).toEqual([
      'a1',
      'a2x',
      'b',
    ]);
  });
});

describe('item parameters', () => {
  const launch = (parameters: string, href = 'index.html'): Scorm12Item =>
    firstItem(
      xml({
        organizations: `<organizations default="org"><organization identifier="org"><title>C</title><item identifier="item" identifierref="res" parameters="${parameters}"><title>L</title></item></organization></organizations>`,
        resources: `<resources><resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="${href}"/></resources>`,
      }),
    );

  it('appends parameters to the launch href and keeps the raw value', () => {
    expect(launch('a=1&amp;b=2')).toMatchObject({
      parameters: 'a=1&b=2',
      launchHref: 'index.html?a=1&b=2',
    });
  });

  it('handles a leading question mark and an href that already has a query', () => {
    expect(launch('?a=1').launchHref).toBe('index.html?a=1');
    expect(launch('?a=1', 'index.html?x=0').launchHref).toBe(
      'index.html?x=0&amp;a=1'.replace('&amp;', '&'),
    );
  });

  it('treats empty parameters as none', () => {
    expect(launch('')).toMatchObject({ parameters: null, launchHref: 'index.html' });
  });

  it('ignores parameters that contain a control character, and warns', () => {
    const text = withItem(
      '<item identifier="item" identifierref="res" parameters="a=1&#10;b=2"><title>L</title></item>',
    );
    expect(warningCodes(text)).toEqual(['invalid-parameters']);
    expect(firstItem(text)).toMatchObject({ parameters: null, launchHref: 'index.html' });
  });
});

describe('ADL item settings', () => {
  const setting = (inner: string): string =>
    withItem(`<item identifier="item" identifierref="res"><title>L</title>${inner}</item>`);

  it.each([
    ['0', 0],
    ['100', 100],
    ['80', 80],
    ['70.5', 70.5],
    [' 65 ', 65],
  ])('reads masteryscore %j', (raw, expected) => {
    const text = setting(`<adlcp:masteryscore>${raw}</adlcp:masteryscore>`);
    expect(firstItem(text).masteryScore).toBe(expected);
    expect(warningCodes(text)).toEqual([]);
  });

  it.each(['101', '-1', 'eighty', '80%', '1e2'])('ignores masteryscore %j and warns', (raw) => {
    const text = setting(`<adlcp:masteryscore>${raw}</adlcp:masteryscore>`);
    expect(firstItem(text).masteryScore).toBeNull();
    expect(warningCodes(text)).toEqual(['invalid-mastery-score']);
  });

  it('treats an empty setting element as absent, without a warning', () => {
    const text = setting(
      '<adlcp:masteryscore/><adlcp:maxtimeallowed></adlcp:maxtimeallowed><adlcp:timelimitaction> </adlcp:timelimitaction><adlcp:datafromlms/><adlcp:prerequisites type="aicc_script"/>',
    );
    expect(firstItem(text)).toMatchObject({
      masteryScore: null,
      maxTimeAllowed: null,
      timeLimitAction: null,
      dataFromLms: null,
      prerequisites: null,
    });
    expect(warningCodes(text)).toEqual([]);
  });

  it('reads maxtimeallowed as a CMITimespan and ignores anything else with a warning', () => {
    expect(
      firstItem(setting('<adlcp:maxtimeallowed>00:30:00</adlcp:maxtimeallowed>')).maxTimeAllowed,
    ).toBe('00:30:00');
    const bad = setting('<adlcp:maxtimeallowed>PT30M</adlcp:maxtimeallowed>');
    expect(firstItem(bad).maxTimeAllowed).toBeNull();
    expect(warningCodes(bad)).toEqual(['invalid-max-time-allowed']);
  });

  it.each(['exit,message', 'exit,no message', 'continue,message', 'continue,no message'])(
    'reads timelimitaction %s',
    (action) => {
      expect(
        firstItem(setting(`<adlcp:timelimitaction>${action}</adlcp:timelimitaction>`))
          .timeLimitAction,
      ).toBe(action);
    },
  );

  it.each(['exit', 'Exit,Message', 'exit, message', 'stop'])(
    'ignores timelimitaction %j and warns',
    (action) => {
      const text = setting(`<adlcp:timelimitaction>${action}</adlcp:timelimitaction>`);
      expect(firstItem(text).timeLimitAction).toBeNull();
      expect(warningCodes(text)).toEqual(['invalid-time-limit-action']);
    },
  );

  it('reads datafromlms as written, entities decoded', () => {
    const text = setting('<adlcp:datafromlms>a=1&amp;b=&lt;2&gt;</adlcp:datafromlms>');
    expect(firstItem(text).dataFromLms).toBe('a=1&b=<2>');
  });

  it('drops the indentation around datafromlms and prerequisites but keeps referenced or CDATA white space', () => {
    const indented = firstItem(
      setting('<adlcp:datafromlms>\n      mode=test\n    </adlcp:datafromlms>'),
    );
    expect(indented.dataFromLms).toBe('mode=test');
    const explicit = firstItem(
      setting(
        '<adlcp:datafromlms>&#32;token&#32;</adlcp:datafromlms>' +
          '<adlcp:prerequisites type="aicc_script">\n<![CDATA[ A1&B2 ]]>\n</adlcp:prerequisites>',
      ),
    );
    expect(explicit.dataFromLms).toBe(' token ');
    expect(explicit.prerequisites).toEqual({ script: ' A1&B2 ', type: 'aicc_script' });
  });

  it('keeps datafromlms longer than cmi.launch_data allows, and warns', () => {
    const exact = setting(`<adlcp:datafromlms>${'x'.repeat(4096)}</adlcp:datafromlms>`);
    expect(warningCodes(exact)).toEqual([]);
    const long = setting(`<adlcp:datafromlms>${'x'.repeat(4097)}</adlcp:datafromlms>`);
    expect(warningCodes(long)).toEqual(['data-from-lms-too-long']);
    expect(firstItem(long).dataFromLms).toHaveLength(4097);
  });

  it('keeps the prerequisites script raw and does not evaluate it', () => {
    const text = setting(
      '<adlcp:prerequisites type="aicc_script">A1&amp;(B2|~C3)&amp;2*{D,E,F}</adlcp:prerequisites>',
    );
    expect(firstItem(text).prerequisites).toEqual({
      script: 'A1&(B2|~C3)&2*{D,E,F}',
      type: 'aicc_script',
    });
    expect(warningCodes(text)).toEqual([]);
  });

  it('keeps prerequisites that name unknown items, with a null type when none is given', () => {
    const text = setting('<adlcp:prerequisites>does-not-exist</adlcp:prerequisites>');
    expect(firstItem(text).prerequisites).toEqual({ script: 'does-not-exist', type: null });
  });

  it('reads the settings whatever prefix is bound to the ADL namespace', () => {
    const text = xml({
      root: 'xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adl="http://www.adlnet.org/xsd/adlcp_rootv1p2"',
      organizations:
        '<organizations default="org"><organization identifier="org"><title>C</title><item identifier="item" identifierref="res"><title>L</title><adl:masteryscore>55</adl:masteryscore></item></organization></organizations>',
      resources:
        '<resources><resource identifier="res" type="webcontent" adl:scormtype="sco" href="index.html"/></resources>',
    });
    expect(firstItem(text)).toMatchObject({ masteryScore: 55, scormType: 'sco' });
  });
});

describe('resources', () => {
  const resource = (attributes: string, inner = ''): string =>
    withResources(`<resource identifier="res" type="webcontent" ${attributes}>${inner}</resource>`);

  it('reads sco and asset', () => {
    expect(firstItem(resource('adlcp:scormtype="sco" href="a.html"')).scormType).toBe('sco');
    expect(firstItem(resource('adlcp:scormtype="asset" href="a.html"')).scormType).toBe('asset');
  });

  it('accepts the SCORM type in another letter case', () => {
    expect(firstItem(resource('adlcp:scormtype="SCO" href="a.html"')).scormType).toBe('sco');
    expect(firstItem(resource('adlcp:scormType="sco" href="a.html"')).scormType).toBe('sco');
    expect(warningCodes(resource('adlcp:scormtype="SCO" href="a.html"'))).toEqual([]);
  });

  it('treats a resource with no scormtype as an asset, and warns', () => {
    const text = resource('href="a.html"');
    expect(firstItem(text).scormType).toBe('asset');
    expect(warningCodes(text)).toEqual(['scormtype-missing']);
  });

  it('treats an unknown scormtype as an asset, and warns', () => {
    const text = resource('adlcp:scormtype="lesson" href="a.html"');
    expect(firstItem(text).scormType).toBe('asset');
    expect(warningCodes(text)).toEqual(['scormtype-invalid']);
  });

  it('reads the type attribute, or null', () => {
    expect(accepted(xml()).manifest.resources[0]?.type).toBe('webcontent');
    const text = withResources('<resource identifier="res" adlcp:scormtype="sco" href="a.html"/>');
    expect(accepted(text).manifest.resources[0]?.type).toBeNull();
  });

  it('rejects a resource with no identifier', () => {
    const text = withResources(
      '<resource identifier="res" adlcp:scormtype="sco" href="a.html"/><resource adlcp:scormtype="asset" href="b.html"/>',
    );
    expect(errorCodes(text)).toEqual(['missing-identifier']);
  });

  it('lists files in order and drops an unsafe one with a warning', () => {
    const text = resource(
      'adlcp:scormtype="sco" href="a.html"',
      '<file href="a.html"/><file href="../outside.js"/><file href="js/app.js"/><file/><file href="http://example.org/x.js"/>',
    );
    const { manifest, warnings } = accepted(text);
    expect(manifest.resources[0]?.files).toEqual(['a.html', 'js/app.js']);
    expect(warnings.map((w) => w.message.match(/\((.+)\)\.$/)?.[1])).toEqual([
      'escapes-package',
      'empty',
      'web-address',
    ]);
    expect(new Set(warnings.map((w) => w.code))).toEqual(new Set(['unsafe-file-href']));
  });

  it('leaves out a file with no href even when an xml:base would give it a path', () => {
    const text = withResources(
      '<resource identifier="res" adlcp:scormtype="sco" xml:base="lesson/" href="a.html"><file/><file href=""/><file href="b.js"/></resource>',
    );
    const { manifest, warnings } = accepted(text);
    expect(manifest.resources[0]?.files).toEqual(['lesson/b.js']);
    expect(warnings.map((w) => w.code)).toEqual(['unsafe-file-href', 'unsafe-file-href']);
  });

  it('lists dependencies and warns about one that points nowhere', () => {
    const text = withResources(
      '<resource identifier="res" adlcp:scormtype="sco" href="a.html"><dependency identifierref="shared"/><dependency identifierref="ghost"/><dependency/></resource>' +
        '<resource identifier="shared" adlcp:scormtype="asset"><file href="shared.js"/></resource>',
    );
    const { manifest, warnings } = accepted(text);
    expect(manifest.resources[0]?.dependencies).toEqual(['shared', 'ghost']);
    expect(warnings.map((w) => [w.code, w.identifier])).toEqual([['missing-dependency', 'res']]);
  });

  it('rejects an item that points at a resource when the resources element is missing', () => {
    const text = xml({ resources: '' });
    expect(errorCodes(text)).toContain('missing-resource');
  });
});

// Namespaces in XML 1.0, section 6.2, and the content packaging and ADL schemas: every attribute
// has no namespace, except adlcp:scormtype.
describe('attributes in a vendor namespace', () => {
  const VENDOR = `${NS_12} xmlns:v="http://example.com/xsd/vendor"`;
  const TWO_RESOURCES =
    '<resources><resource identifier="res" adlcp:scormtype="sco" href="index.html"><file/><dependency/></resource><resource identifier="other"/></resources>';
  const text = (): string =>
    xml({
      root: VENDOR,
      organizations:
        '<organizations><organization identifier="org"><title>C</title><item identifier="item" identifierref="res"><title>L</title><adlcp:prerequisites>A1</adlcp:prerequisites></item><item identifier="folder"><title>F</title></item></organization><organization identifier="second"><title>S</title></organization></organizations>',
      resources: TWO_RESOURCES,
    });

  it.each([
    ['the version of the manifest', '<manifest ', 'v:version="9"'],
    ['the default organization', '<organizations', 'v:default="second"'],
    ['the visibility of an item', '<item identifier="item" ', 'v:isvisible="false"'],
    ['the parameters of an item', '<item identifier="item" ', 'v:parameters="?a=1"'],
    ['the resource of an item', '<item identifier="folder"', 'v:identifierref="res"'],
    ['the type of prerequisites', '<adlcp:prerequisites', 'v:type="aicc_script"'],
    ['the type of a resource', '<resource identifier="res" ', 'v:type="webcontent"'],
    ['the href of a resource', '<resource identifier="other"', 'v:href="other.html"'],
    ['the SCORM type of a resource', '<resource identifier="other"', 'v:scormtype="sco"'],
    ['the href of a file', '<file', 'v:href="theirs.js"'],
    ['the target of a dependency', '<dependency', 'v:identifierref="other"'],
  ])('do not set %s', (_what, tag, attributes) => {
    const plain = text();
    const extended = plain.replace(tag, `${tag.trimEnd()} ${attributes} `);
    expect(extended).not.toBe(plain);
    expect(accepted(extended)).toEqual(accepted(plain));
  });

  it.each([
    ['manifest', '<manifest identifier='],
    ['organization', '<organization identifier='],
    ['item', '<item identifier='],
    ['resource', '<resource identifier='],
  ])('do not identify the %s', (_what, tag) => {
    const renamed = xml({ root: VENDOR }).replace(tag, tag.replace('identifier', 'v:identifier'));
    expect(errorCodes(renamed)).toContain('missing-identifier');
  });

  it('do not say sco or asset before the one of the ADL namespace', () => {
    const marked = xml({ root: VENDOR }).replace('adlcp:scormtype', 'v:scormtype="asset" $&');
    expect(firstItem(marked).scormType).toBe('sco');
    expect(warningCodes(marked)).toEqual([]);
  });

  // The example of a manifest element in CAM 2.3.5.1 declares this older namespace.
  it('do not include the ADL namespace of the example in the CAM', () => {
    const root = VENDOR.replace('adlcp_rootv1p2', 'adl_cp_rootv1p1');
    expect(root).not.toBe(VENDOR);
    expect(firstItem(xml({ root })).scormType).toBe('sco');
    expect(warningCodes(xml({ root }))).toEqual([]);
  });

  it('leave a scormtype written without its prefix readable', () => {
    expect(firstItem(xml().replace('adlcp:scormtype', 'scormtype')).scormType).toBe('sco');
  });
});

// CAM 2.3.5.3.1.2.4 to 2.3.5.3.1.2.8 name elements of the ADL namespace.
describe('ADL settings in a vendor namespace', () => {
  const VENDOR = `${NS_12} xmlns:v="http://example.com/xsd/vendor"`;
  const OTHER = 'element-in-other-namespace';
  const withSettings = (settings: string, root = VENDOR): string =>
    withItem(
      `<item identifier="item" identifierref="res"><title>L</title>${settings}</item>`,
    ).replace(NS_12, root);

  it('does not take the pass mark from a vendor element before the ADL one', () => {
    const text = withSettings(
      '<v:masteryscore>10</v:masteryscore><adlcp:masteryscore>80</adlcp:masteryscore>',
    );
    expect(firstItem(text).masteryScore).toBe(80);
    expect(warningCodes(text)).toEqual([OTHER]);
  });

  it.each([
    ['masteryscore', '10'],
    ['maxtimeallowed', '01:00:00'],
    ['timelimitaction', 'exit,message'],
    ['datafromlms', 'mode=test'],
    ['prerequisites', 'A1'],
  ])('ignores a vendor %s on its own, and warns', (name, value) => {
    const text = withSettings(`<v:${name}>${value}</v:${name}>`);
    expect(firstItem(text)).toEqual(firstItem(withSettings('')));
    const [warning] = accepted(text).warnings;
    expect(warning).toMatchObject({ code: OTHER, identifier: 'item' });
    expect(warning?.message).toContain('http://example.com/xsd/vendor');
  });

  it.each([
    ['of the example in the CAM', NS_12.replace('adlcp_rootv1p2', 'adl_cp_rootv1p1'), 'adlcp:'],
    ['of the schema', NS_12, 'adlcp:'],
    ['that a setting without its prefix gets', NS_12, ''],
  ])('reads the settings in the namespace %s', (_which, root, prefix) => {
    const text = withSettings(`<${prefix}masteryscore>70</${prefix}masteryscore>`, root);
    expect(firstItem(text).masteryScore).toBe(70);
    expect(warningCodes(text)).toEqual([]);
  });

  it('takes the ADL element before one without its prefix', () => {
    const text = withSettings(
      '<masteryscore>10</masteryscore><adlcp:masteryscore>80</adlcp:masteryscore>',
    );
    expect(firstItem(text).masteryScore).toBe(80);
  });
});

describe('xml:base', () => {
  it('prefixes manifest, resources and resource bases in that order', () => {
    const text = xml({
      root: `${NS_12} xml:base="one/"`,
      resources:
        '<resources xml:base="two/"><resource identifier="res" adlcp:scormtype="sco" xml:base="three/" href="index.html"><file href="index.html"/></resource></resources>',
    });
    const { manifest } = accepted(text);
    expect(manifest.resources[0]?.href).toBe('one/two/three/index.html');
    expect(manifest.resources[0]?.files).toEqual(['one/two/three/index.html']);
  });

  it('rejects a base that points outside the package', () => {
    const text = xml({
      resources:
        '<resources xml:base="../"><resource identifier="res" adlcp:scormtype="sco" href="index.html"/></resources>',
    });
    expect(errorCodes(text)).toContain('unsafe-href');
  });
});

describe('unsafe launch hrefs', () => {
  it.each([
    ['a script URL', 'javascript:alert(1)'],
    ['a data URL', 'data:text/html,hello'],
    ['a file URL', 'file:///index.html'],
    ['a web address behind a script URL base', 'javascript:x/https://example.org/'],
    ['a server-root path', '/index.html'],
    ['a parent directory', '../index.html'],
    ['a backslash', 'content\\index.html'],
    ['encoded dots', '%2e%2e/index.html'],
    ['an encoded slash', '..%2findex.html'],
    ['an encoded backslash', '..%5cindex.html'],
    ['double encoding', '%252e%252e/index.html'],
    ['malformed encoding', '%zz/index.html'],
  ])('rejects %s', (_label, href) => {
    const problems = rejected(
      withResources(`<resource identifier="res" adlcp:scormtype="sco" href="${href}"/>`),
    );
    const unsafe = problems.find((p) => p.code === 'unsafe-href');
    expect(unsafe?.identifier).toBe('res');
    expect(unsafe?.severity).toBe('error');
  });

  it('rejects an unsafe href even on a resource no item uses', () => {
    const text = withResources(
      '<resource identifier="res" adlcp:scormtype="sco" href="index.html"/><resource identifier="spare" adlcp:scormtype="asset" href="javascript:alert(1)"/>',
    );
    expect(errorCodes(text)).toEqual(['unsafe-href']);
  });

  // IMS CP lets a resource href be a URL. This LMS serves content from the package only, so a
  // web address is reported and not launched, and the rest of the package is still used.
  it.each(['https://example.org/', 'http://example.org/a.html', '//example.org/a.html'])(
    'only warns about the web address %s on a resource no item uses',
    (href) => {
      const { manifest, warnings } = accepted(
        withResources(
          `<resource identifier="res" adlcp:scormtype="sco" href="index.html"/><resource identifier="spare" adlcp:scormtype="asset" href="${href}"/>`,
        ),
      );
      expect(warnings.map((p) => p.code)).toEqual(['href-on-web']);
      expect(manifest.resources[1]?.href).toBeNull();
    },
  );

  it('warns that an item on the web cannot be launched, and needs another to launch', () => {
    const web = '<resource identifier="res" adlcp:scormtype="sco" href="https://example.org/"/>';
    const problems = rejected(withResources(web));
    expect(problems.map((p) => [p.severity, p.code])).toEqual([
      ['error', 'no-launchable-item'],
      ['warning', 'href-on-web'],
      ['warning', 'launch-on-web'],
    ]);
  });

  it('does not also call the resource missing or href-less when its href was refused', () => {
    const codes = errorCodes(
      withResources('<resource identifier="res" adlcp:scormtype="sco" href="/etc/passwd"/>'),
    );
    expect(codes).toEqual(['unsafe-href', 'no-launchable-item']);
    expect(
      rejected(
        withResources('<resource identifier="res" adlcp:scormtype="sco" href="/etc/passwd"/>'),
      ).filter((p) => p.severity === 'warning'),
    ).toEqual([]);
  });
});

describe('identifiers', () => {
  it('rejects two resources with the same identifier', () => {
    const problems = rejected(
      withResources(
        '<resource identifier="res" adlcp:scormtype="sco" href="a.html"/><resource identifier="res" adlcp:scormtype="sco" href="b.html"/>',
      ),
    );
    expect(problems.map((p) => [p.code, p.identifier])).toEqual([['duplicate-identifier', 'res']]);
  });

  it('rejects two items with the same identifier, even in different organizations', () => {
    const text = xml({
      organizations:
        '<organizations default="one">' +
        '<organization identifier="one"><title>1</title><item identifier="same" identifierref="res"><title>A</title></item></organization>' +
        '<organization identifier="two"><title>2</title><item identifier="same" identifierref="res"><title>B</title></item></organization>' +
        '</organizations>',
    });
    expect(errorCodes(text)).toEqual(['duplicate-identifier']);
  });

  it('rejects an identifier shared by an item and a resource, an organization, or the manifest', () => {
    expect(
      errorCodes(withItem('<item identifier="res" identifierref="res"><title>L</title></item>')),
    ).toEqual(['duplicate-identifier']);
    expect(
      errorCodes(withItem('<item identifier="org" identifierref="res"><title>L</title></item>')),
    ).toEqual(['duplicate-identifier']);
    expect(
      errorCodes(withItem('<item identifier="pkg" identifierref="res"><title>L</title></item>')),
    ).toEqual(['duplicate-identifier']);
  });

  it('reports an identifier used three times once', () => {
    const text = withItem(
      '<item identifier="x" identifierref="res"><title>1</title></item><item identifier="x" identifierref="res"><title>2</title></item><item identifier="x" identifierref="res"><title>3</title></item>',
    );
    expect(errorCodes(text)).toEqual(['duplicate-identifier']);
  });

  it('treats identifiers as case sensitive', () => {
    const text = withItem(
      '<item identifier="Item" identifierref="res"><title>1</title></item><item identifier="item" identifierref="res"><title>2</title></item>',
    );
    expect(accepted(text).warnings).toEqual([]);
  });
});

describe('sub-manifests', () => {
  const SUB =
    '<manifest identifier="sub"><organizations/><resources><resource identifier="sub-res" adlcp:scormtype="sco" href="sub.html"/></resources></manifest>';

  it('ignores a nested manifest and warns', () => {
    expect(warningCodes(xml({ extra: SUB }))).toEqual(['sub-manifest-ignored']);
  });

  it('rejects an item that points at a sub-manifest', () => {
    const text = xml({
      extra: SUB,
      organizations:
        '<organizations default="org"><organization identifier="org"><title>C</title><item identifier="item" identifierref="sub"><title>L</title></item><item identifier="ok" identifierref="res"><title>L</title></item></organization></organizations>',
    });
    expect(errorCodes(text)).toEqual(['sub-manifest-unsupported']);
  });

  it('does not let an item launch a resource that lives in a sub-manifest', () => {
    const text = xml({
      extra: SUB,
      organizations:
        '<organizations default="org"><organization identifier="org"><title>C</title><item identifier="item" identifierref="sub-res"><title>L</title></item></organization></organizations>',
    });
    expect(errorCodes(text)).toContain('missing-resource');
  });
});

describe('hostile or broken input', () => {
  const BAD_FILES = '<file href="/x"/>'.repeat(250);

  it('reports at most 100 warnings and says how many problems were left out', () => {
    const { warnings } = accepted(
      withResources(
        `<resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="index.html">${BAD_FILES}</resource>`,
      ),
    );
    expect(warnings).toHaveLength(101);
    expect(warnings.slice(0, 100).every((warning) => warning.code === 'unsafe-file-href')).toBe(
      true,
    );
    expect(warnings[100]).toMatchObject({ severity: 'warning', code: 'too-many-problems' });
    expect(warnings[100]?.message).toContain('150');
  });

  it('keeps the errors when warnings have already filled the list', () => {
    const problems = rejected(
      xml({
        resources: `<resources><resource identifier="other" type="webcontent" adlcp:scormtype="sco" href="index.html">${BAD_FILES}</resource></resources>`,
      }),
    );
    expect(problems.filter((problem) => problem.severity === 'error').map((p) => p.code)).toEqual([
      'missing-resource',
      'no-launchable-item',
    ]);
  });

  it('reports at most 100 errors', () => {
    const items = '<item><title>t</title></item>'.repeat(180);
    const problems = rejected(withItem(items));
    expect(problems.filter((problem) => problem.code === 'missing-identifier')).toHaveLength(100);
    expect(problems.at(-1)).toMatchObject({ code: 'too-many-problems' });
  });

  it('shortens a very long identifier in the problems it reports', () => {
    const long = 'r'.repeat(5000);
    const { warnings } = accepted(
      xml({
        organizations: `<organizations default="org"><organization identifier="org"><title>Course</title><item identifier="item" identifierref="${long}"><title>Lesson</title></item></organization></organizations>`,
        resources: `<resources><resource identifier="${long}" type="webcontent" href="index.html"/></resources>`,
      }),
    );
    expect(warnings.map((warning) => warning.code)).toEqual(['scormtype-missing']);
    expect(warnings[0]?.message.length).toBeLessThan(400);
    expect(warnings[0]?.identifier?.length).toBeLessThan(400);
    expect(warnings[0]?.identifier?.startsWith('rrrr')).toBe(true);
  });

  it('rejects a manifest over the size limit', () => {
    const problems = readScorm12Manifest(xml(), { maxLength: 100 });
    expect(problems).toMatchObject({ ok: false, problems: [{ code: 'too-large' }] });
  });

  it('has a default size limit of one million characters', () => {
    const unpadded = xml({ extra: '<!---->' }).length;
    const sized = (length: number): string =>
      xml({ extra: `<!--${'x'.repeat(length - unpadded)}-->` });
    expect(sized(1_000_000)).toHaveLength(1_000_000);
    expect(warningCodes(sized(1_000_000))).toEqual([]);
    expect(errorCodes(sized(1_000_001))).toEqual(['too-large']);
  });

  it('reads a manifest that lists ten thousand files', () => {
    const files = Array.from(
      { length: 10_000 },
      (_unused, n) => `<file href="content/assets/slides/slide_${n}/picture_${n}.png"/>`,
    );
    const text = withResources(
      `<resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="index.html">${files.join('')}</resource>`,
    );
    expect(accepted(text).manifest.resources[0]?.files).toHaveLength(10_000);
  }, 60_000);

  it('rejects items nested deeper than the depth limit', () => {
    const depth = 70;
    const nested = '<item identifier="i"><title>t</title>'.repeat(depth) + '</item>'.repeat(depth);
    expect(errorCodes(withItem(nested))).toEqual(['too-deep']);
  });

  it('accepts ten levels of nested items', () => {
    const open = Array.from(
      { length: 10 },
      (_unused, n) => `<item identifier="i${n}" identifierref="res"><title>t${n}</title>`,
    ).join('');
    const { manifest } = accepted(withItem(open + '</item>'.repeat(10)));
    let depth = 0;
    let level = manifest.organizations[0]?.items;
    while (level && level.length > 0) {
      depth += 1;
      level = level[0]?.children;
    }
    expect(depth).toBe(10);
  });

  it('honours a custom depth limit', () => {
    expect(readScorm12Manifest(xml(), { maxDepth: 3 })).toMatchObject({
      ok: false,
      problems: [{ code: 'too-deep' }],
    });
  });

  it('rejects a DOCTYPE, so no entity is ever expanded or fetched', () => {
    const text = `<!DOCTYPE manifest [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>${xml()}`;
    expect(errorCodes(text)).toEqual(['doctype-not-allowed']);
  });

  it.each([
    ['', 'invalid-xml'],
    ['not xml', 'invalid-xml'],
    ['<manifest>', 'invalid-xml'],
  ])('rejects %j', (text, code) => {
    expect(errorCodes(text)).toEqual([code]);
  });

  it('reports every problem it finds, not just the first', () => {
    const text = xml({
      organizations:
        '<organizations default="org"><organization identifier="org"><title>C</title>' +
        '<item identifier="a" identifierref="ghost"><title>A</title></item>' +
        '<item identifier="a" identifierref="res"><title>B</title></item>' +
        '</organization></organizations>',
      resources:
        '<resources><resource identifier="res" adlcp:scormtype="sco" href="../x.html"/></resources>',
    });
    expect(errorCodes(text).sort()).toEqual([
      'duplicate-identifier',
      'missing-resource',
      'no-launchable-item',
      'unsafe-href',
    ]);
  });

  it('gives every problem a severity, a code and a message', () => {
    for (const problem of rejected(xml({ organizations: '' }))) {
      expect(problem.message.length).toBeGreaterThan(10);
      expect(['error', 'warning']).toContain(problem.severity);
    }
  });

  it('lists errors first and keeps the warnings when the manifest is rejected', () => {
    const problems = rejected(xml({ metadata: '', organizations: '' }));
    expect(problems.map((p) => [p.severity, p.code])).toEqual([
      ['error', 'no-organization'],
      ['warning', 'schema-version-missing'],
    ]);
  });
});
