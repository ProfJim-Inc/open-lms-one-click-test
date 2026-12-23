import { describe, expect, it } from 'vitest';
import { IMPORT_LIMITS } from '@open-lms/contracts';
import { readFile } from '../lines.js';

const utf8 = (text: string): Buffer => Buffer.from(text, 'utf8');
const peopleIn = (bytes: Buffer) =>
  readFile(bytes).lines.map(({ email, cells }) => ({ ...cells, email }));
const problems = (text: string) => readFile(utf8(text)).lines.map(({ problem }) => problem);
const faultOf = (bytes: Buffer): string | undefined => {
  try {
    readFile(bytes);
    return undefined;
  } catch (err) {
    return (err as { details?: { path: string }[] }).details?.[0].path;
  }
};

const ZOE = { email: 'zoe@example.test', name: 'Zoë Ünal', team: 'Köln', role: 'manager' };
const TEXT = 'email,name,team,role\r\nzoe@example.test,Zoë Ünal,Köln,manager\r\n';

describe('the encodings a CSV comes in', () => {
  const swapped = Buffer.from(TEXT, 'utf16le').swap16();
  it.each([
    ['UTF-8', utf8(TEXT), 'utf-8'],
    ['UTF-8 with a mark, as Excel saves it', utf8(`\uFEFF${TEXT}`), 'utf-8'],
    ['UTF-16', Buffer.from(`\uFEFF${TEXT}`, 'utf16le'), 'utf-16'],
    ['UTF-16, the other way round', Buffer.concat([Buffer.from([0xfe, 0xff]), swapped]), 'utf-16'],
    ["Excel's plain CSV on Windows", Buffer.from(TEXT, 'latin1'), 'windows-1252'],
  ])('reads %s', (_what, bytes, encoding) => {
    expect(peopleIn(bytes)).toEqual([ZOE]);
    expect(readFile(bytes).encoding).toBe(encoding);
  });

  it.each([
    ['a workbook', Buffer.from('PK\u0003\u0004\u0014\0\u0006\0', 'latin1')],
    ['half a UTF-16 letter', Buffer.from([0xff, 0xfe, 0x41])],
  ])('refuses %s', (_what, bytes) => {
    expect(faultOf(bytes)).toBe('file.encoding');
  });
});

describe('the columns', () => {
  it.each([
    ['another order', 'Role,Team,E-mail,Full name\nmanager,Köln,zoe@example.test,Zoë Ünal'],
    ['semicolons', 'email;name;team;role\nzoe@example.test;Zoë Ünal;Köln;manager'],
    ['tabs', 'email\tname\tteam\trole\nzoe@example.test\tZoë Ünal\tKöln\tmanager'],
    ['a line for Excel', 'sep=;\r\nemail;name;team;role\r\nzoe@example.test;Zoë Ünal;Köln;manager'],
    [
      'spaces around',
      ' EMAIL , Display_Name , team , role \n zoe@example.test , Zoë Ünal , Köln , manager ',
    ],
    ['quotes', '"email","name","team","role"\n"zoe@example.test","Zoë Ünal","Köln","manager"'],
  ])('reads %s', (_what, text) => {
    expect(peopleIn(utf8(text))).toEqual([ZOE]);
  });

  it('needs only the email', () => {
    expect(peopleIn(utf8('email\nzoe@example.test'))).toEqual([
      { email: 'zoe@example.test', name: '', team: '', role: '' },
    ]);
  });

  it('names those it does not use', () => {
    const { ignoredColumns } = readFile(utf8('Phone,email,,Office\n1,a@b.test,,x'));
    expect(ignoredColumns).toEqual(['Phone', 'Office']);
  });

  it.each([
    ['no email column', 'name,team\nZoë,Köln', 'file.columns'],
    ['people without a first line of names', 'zoe@example.test,Zoë', 'file.columns'],
    ['a column named twice', 'email,name,e-mail\na@b.test,A,c@d.test', 'file.columns'],
    ['nothing', '', 'file.empty'],
    ['blank lines', '\r\n \r\n', 'file.empty'],
    ['columns but nobody', 'email,name\r\n', 'file.empty'],
    ['an open quote', 'email,name\na@b.test,"A', 'file.quotes'],
  ])('refuses %s', (_what, text, path) => {
    expect(faultOf(utf8(text))).toBe(path);
  });
});

describe('the lines', () => {
  it('says why a line names nobody new', () => {
    const text = [
      'name,email',
      'Ada,ada@example.test',
      'No email,',
      'Not one,ada at example',
      'Again,ADA@example.test',
      'Smith, Ada,s@example.test',
    ].join('\n');
    expect(problems(text)).toEqual([
      undefined,
      'no_email',
      'invalid_email',
      'duplicate',
      'extra_cells',
    ]);
  });

  it('takes empty cells past the last column, as Excel adds them', () => {
    expect(problems('email,,\na@b.test,,,,')).toEqual([undefined]);
  });

  it.each(['=HYPERLINK("http://x.test")', '+1', '-1', '@SUM(A1)'])('keeps %s as text', (name) => {
    const cell = `"${name.replaceAll('"', '""')}"`;
    expect(peopleIn(utf8(`email,name\na@b.test,${cell}`))[0].name).toBe(name);
  });

  it('reads as many as the limit and refuses one more', () => {
    const file = (count: number) =>
      utf8(`email\n${Array.from({ length: count }, (_, n) => `p${n}@example.test`).join('\n')}`);
    expect(readFile(file(IMPORT_LIMITS.lines)).lines).toHaveLength(IMPORT_LIMITS.lines);
    expect(faultOf(file(IMPORT_LIMITS.lines + 1))).toBe('file.lines');
  });
});
