import { describe, expect, it } from 'vitest';
import { inviteColours, inviteMessage, type InviteMessageInput } from '../invite-message.js';
import { MAIL_THEME } from '../theme.js';

const URL = 'https://lms.test/invite/q83vEjRWeJCrze8BI0VniQ_-aGVsbG8td29ybGQtMTIzNDU2Nzg';
const UNBROKEN = 'W'.repeat(300);
const htmlOf = (changes: Partial<InviteMessageInput> = {}): string =>
  inviteMessage({
    organisationName: 'Harbour School',
    recipientEmail: 'ada@example.com',
    inviteUrl: URL,
    expiresInDays: 7,
    joining: { roles: [], secondStep: false, choosesPassword: true },
    ...changes,
  }).html;

/** The style of every paragraph that holds `text`. */
const stylesAround = (html: string, text: string): string[] =>
  [...html.matchAll(/<p[^>]*style="([^"]*)"[^>]*>(?:(?!<\/p>)[\s\S])*<\/p>/g)]
    .filter(([paragraph]) => paragraph.includes(text))
    .map(([, style]) => style);

const declared = (style: string): string[] =>
  style
    .split(';')
    .filter(Boolean)
    .map((declaration) => declaration.split(':')[0].trim());

describe('a long word with no place to break', () => {
  it.each([
    ['the organisation’s name', { organisationName: UNBROKEN }, 2],
    ['the name of who invited', { inviterName: UNBROKEN }, 1],
    ['the address invited', { recipientEmail: `${UNBROKEN}@example.com` }, 1],
  ])('wraps inside the column when it is %s', (_what, changes, paragraphs) => {
    const styles = stylesAround(htmlOf(changes), UNBROKEN);

    expect(styles).toHaveLength(paragraphs);
    for (const style of styles) {
      expect(style).toContain('overflow-wrap:anywhere');
      expect(style).toContain('word-break:break-word');
    }
  });
});

describe('the styles', () => {
  it.each([undefined, '#FFD400', '#0B1F3A'])(
    'say each thing once, so no mail program has to pick: primary colour %s',
    (primaryColor) => {
      const html = htmlOf({ primaryColor, inviterName: 'Priya Shah' });
      const styles = [...html.matchAll(/style="([^"]*)"/g)].map(([, style]) => style);

      expect(styles.length).toBeGreaterThan(10);
      for (const style of styles) {
        expect(declared(style), style).toEqual([...new Set(declared(style))]);
      }
    },
  );

  it('gives the words that are the link the accent of either page, bold and underlined', () => {
    const [, style] = /<a href="[^"]*" class="accent" style="([^"]*)">Open/.exec(htmlOf()) ?? [];

    expect(style).toBe('color:#10515A;font-weight:600;text-decoration:underline');
  });
});

describe('the space below each part', () => {
  it.each([
    ['the greeting', 'Hi there,', 'margin:0 0 16px'],
    ['the message', 'invited to join', 'margin:0 0 24px'],
    ['a line before the last one about joining', 'joining as', 'margin:0 0 16px'],
    ['the last line about joining', 'Create a password', 'margin:0 0 24px'],
    ['the first helper line', 'Sign in with', 'margin:0'],
  ])('is right for %s', (_what, text, margin) => {
    const [style] = stylesAround(htmlOf(), text);

    expect(style.split(';')).toContain(margin);
  });

  it('is 32px for the button', () => {
    expect(htmlOf()).toContain('border="0" style="margin:0 0 32px"><tr>');
  });

  it('is 50px above the hairline and 30px below it', () => {
    expect(htmlOf()).toMatch(/<div class="hairline" style="[^"]*;margin:50px 0 30px;/);
  });
});

describe('the footer', () => {
  it('says each thing on a line of its own, in one quiet paragraph', () => {
    const [footer, ...others] = htmlOf()
      .split('<p')
      .filter((part) => part.includes('automated'));

    expect(others).toEqual([]);
    expect(footer.slice(footer.indexOf('>') + 1, footer.indexOf('</p>')).split('<br>')).toEqual([
      'This is an automated message. Please do not reply.',
      'You&#39;re receiving this because you were invited to join Harbour School.',
      'If you weren&#39;t expecting it, you can ignore this email.',
    ]);
  });
});

describe('the button under the pointer', () => {
  const INLINE = /<a href="[^"]*" class="button" style="([^"]*)">/;
  const RULE =
    /^\.button:hover,\.button:focus\{background:(#[0-9A-F]{6})!important;color:(#[0-9A-F]{6})!important\}$/m;

  it.each([undefined, '#FFD400', '#0B1F3A', '#777777', '#000'])(
    'repaints to the hover shade where style sheets are read: primary colour %s',
    (primaryColor) => {
      const html = htmlOf({ primaryColor });
      const colours = inviteColours(primaryColor);

      expect(html.match(RULE)?.slice(1)).toEqual([colours.hover, colours.onHover]);
      expect(html.split('class="button"')).toHaveLength(2);
    },
  );

  it('looks as it did where style sheets are ignored: the inline styles are untouched', () => {
    const html = htmlOf();

    expect(html.match(INLINE)?.[1]).toBe(
      'font-family:Inter, Arial, Helvetica, sans-serif;display:inline-block;padding:14px 22px;font-size:16px;font-weight:600;line-height:1;color:#FFFFFF;text-decoration:none;border-radius:6px',
    );
    expect(html).toContain(
      `<td bgcolor="${MAIL_THEME.primary}" style="background:${MAIL_THEME.primary};border-radius:6px">`,
    );
  });

  it('keeps its hover shade in dark mode: the dark rules repaint the page, not the button', () => {
    const html = htmlOf();
    const dark = html.slice(
      html.indexOf('@media (prefers-color-scheme:dark)'),
      html.indexOf('</style>'),
    );

    expect(html.indexOf('.button:hover')).toBeLessThan(
      html.indexOf('@media (prefers-color-scheme:dark)'),
    );
    expect(dark).not.toContain('.button');
  });
});
