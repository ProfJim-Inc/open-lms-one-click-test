import { describe, expect, it } from 'vitest';
import { refusalTexts, type Refusal } from '../refusals';

const about = (refusal: Partial<Refusal>): string[] =>
  refusalTexts({
    code: 'package_refused',
    problems: [],
    changesType: false,
    allSent: true,
    into: 'course',
    ...refusal,
  });

const KNOWN = [
  'not_a_zip',
  'too_large',
  'too_many_files',
  'too_large_unpacked',
  'file_too_large',
  'zip_bomb',
  'unsafe_path',
  'duplicate_path',
  'unsafe_file_type',
  'unsupported_entry',
  'no_manifest',
  'manifest_too_large',
  'manifest_invalid',
  'launch_file_missing',
  'scorm_version_unsupported',
  'multi_sco_unsupported',
  'multi_au_unsupported',
  'no_sco',
];

describe('why a package was not added', () => {
  const general = about({ problems: ['something_new'] })[0];

  it.each(KNOWN)('has words of its own for %s', (problem) => {
    const said = about({ problems: [problem] });
    expect(said).toHaveLength(1);
    expect(said[0]).not.toBe(general);
    expect(said[0]).not.toContain('_');
  });

  it('says a reason once, however many places it was found in', () => {
    const said = about({ problems: ['manifest_invalid', 'manifest_invalid', 'no_sco'] });
    expect(said).toHaveLength(2);
  });

  it('never shows a code it does not know, nor one that is a word of the language', () => {
    expect(about({ problems: ['constructor'] })).toEqual([general]);
    expect(about({ code: 'toString' })[0]).toMatch(/^Something went wrong/);
  });

  it('tells a course of another type from one that is being changed', () => {
    expect(about({ code: 'conflict', changesType: true })[0]).toMatch(/keeps its type/);
    expect(about({ code: 'conflict', changesType: false })[0]).toMatch(/Someone else/);
  });

  it('does not name a size when something in front of the LMS stopped the file', () => {
    expect(about({ code: 'over_limit' })[0]).toMatch(/Ask the person who runs it to raise/);
  });

  it('says who can help when there is no room for the file', () => {
    expect(about({ code: 'storage_unavailable' })[0]).toMatch(/may be full: ask an admin/);
  });

  it('says it may have worked when the answer was lost after the last byte', () => {
    expect(about({ code: 'unreachable', allSent: true })[0]).toMatch(/may be in the course/);
    expect(about({ code: 'unreachable', allSent: false })[0]).toMatch(/Check your connection/);
  });

  it('speaks of the place it was sent to', () => {
    expect(about({ code: 'not_found', into: 'module' })[0]).toMatch(/^This module/);
    expect(about({ code: 'not_found', into: 'item' })[0]).toMatch(/^This item/);
    expect(about({ code: 'module_full', into: 'module' })[0]).toMatch(/^This module is full/);
    expect(about({ code: 'course_full', into: 'module' })[0]).toMatch(/^This course is full/);
    expect(about({ code: 'conflict', changesType: true, into: 'item' })[0]).toMatch(/new item/);
    expect(about({ code: 'conflict', changesType: false, into: 'module' })[0]).toMatch(/Someone/);
  });
});
