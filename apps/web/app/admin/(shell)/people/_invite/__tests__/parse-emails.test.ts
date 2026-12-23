import { describe, expect, it } from 'vitest';
import { EMAIL_LIMIT, parseEmails } from '../parse-emails';

const A = 'ana@example.com';
const B = 'ben@example.com';
const C = 'cy@example.com';
const many = (count: number): string =>
  Array.from({ length: count }, (_unused, index) => `p${index}@example.com`).join('\n');

describe('reading the addresses typed into one field', () => {
  it.each([
    ['new lines', `${A}\n${B}\n${C}`],
    ['Windows new lines', `${A}\r\n${B}\r\n${C}`],
    ['commas', `${A},${B},${C}`],
    ['semicolons', `${A};${B};${C}`],
    ['spaces', `${A} ${B} ${C}`],
    ['tabs', `${A}\t${B}\t${C}`],
    ['a mix, with gaps and a trailing comma', `  ${A}, ${B};\n\n ${C} ,`],
  ])('splits on %s', (_name, text) => {
    expect(parseEmails(text).valid).toEqual([A, B, C]);
  });

  it.each([
    ['a name before each address', `Ana Lee <${A}>; Ben Ray <${B}>; Cy <${C}>`],
    ['names and commas', `Ana Lee <${A}>, Ben Ray <${B}>, Cy <${C}>`],
    ['quoted names that hold a comma', `"Lee, Ana" <${A}>, "Ray; Ben" <${B}>\n"Cy" <${C}>`],
    ['a line each, some with a name and some bare', `Ana Lee <${A}>\n${B}\n<${C}>`],
    ['names with no separator but the brackets', `Ana Lee <${A}> Ben Ray <${B}> Cy <${C}>`],
    ['an address list as a mail program copies it', `Ana <${A}>;Ben <${B}>;  ${C};`],
  ])('takes the address out of %s', (_name, text) => {
    expect(parseEmails(text)).toEqual({
      valid: [A, B, C],
      invalid: [],
      repeated: 0,
      tooMany: false,
    });
  });

  it('marks what is inside the brackets when it is not an address, not the name before it', () => {
    expect(parseEmails(`Ana Lee <ana@>, ${B}`)).toMatchObject({ valid: [B], invalid: ['ana@'] });
  });

  it('reads a bracket that never closes as it is typed', () => {
    expect(parseEmails(`Ana <${A}`).invalid).toEqual(['Ana', `<${A}`]);
  });

  it.each([
    ['nothing', ''],
    ['only separators', ' ,;\n\t '],
  ])('finds no address in %s', (_name, text) => {
    expect(parseEmails(text)).toEqual({ valid: [], invalid: [], repeated: 0, tooMany: false });
  });

  it.each([
    ['upper case', 'Ana@Example.COM', A],
    ['mixed case with spaces around', '  aNa@example.com  ', A],
  ])('lower-cases %s, as the API does', (_name, text, email) => {
    expect(parseEmails(text).valid).toEqual([email]);
  });

  it.each([
    ['the same address twice', `${A}, ${A}`, 1],
    ['the same address in another case', `${A}\nANA@example.com\n${B}`, 1],
    ['three of one and two of another', `${A} ${B} ${A} ${B} ${A}`, 3],
  ])('keeps one of %s', (_name, text, repeated) => {
    const read = parseEmails(text);
    expect(read.valid.filter((email) => email === A)).toEqual([A]);
    expect(read.repeated).toBe(repeated);
  });

  it.each([
    ['no @', 'ana.example.com'],
    ['no domain', 'ana@'],
    ['no name', '@example.com'],
    ['longer than an address can be', `${'a'.repeat(250)}@example.com`],
  ])('marks an address with %s as not valid, as typed', (_name, wrong) => {
    expect(parseEmails(`${A}, ${wrong}`)).toMatchObject({ valid: [A], invalid: [wrong] });
  });

  it('counts a wrong address typed twice once', () => {
    expect(parseEmails('nope, nope, Nope')).toMatchObject({ invalid: ['nope'], repeated: 2 });
  });

  it.each([
    [EMAIL_LIMIT - 1, false],
    [EMAIL_LIMIT, false],
    [EMAIL_LIMIT + 1, true],
  ])('with %i addresses, says whether that is too many: %s', (count, tooMany) => {
    const read = parseEmails(many(count));
    expect(read.valid).toHaveLength(count);
    expect(read.tooMany).toBe(tooMany);
  });

  it('counts wrong addresses towards the limit, and repeats not', () => {
    const wrong = Array.from({ length: 2 }, (_unused, index) => `wrong${index}`).join(' ');
    expect(parseEmails(`${many(EMAIL_LIMIT - 1)} ${wrong}`).tooMany).toBe(true);
    expect(parseEmails(`${many(EMAIL_LIMIT)} p0@example.com`).tooMany).toBe(false);
  });

  it('keeps the order they were typed in', () => {
    expect(parseEmails(`${C}\n${A}\n${B}`).valid).toEqual([C, A, B]);
  });
});
