import { describe, expect, it } from 'vitest';
import { contrast, NOTICEABLE, READABLE } from '../colour.js';
import { inviteColours, inviteMessage, type InviteMessageInput } from '../invite-message.js';
import { MAIL_THEME } from '../theme.js';

const URL = 'https://lms.test/invite/q83vEjRWeJCrze8BI0VniQ_-aGVsbG8td29ybGQtMTIzNDU2Nzg';
const input = (changes: Partial<InviteMessageInput> = {}): InviteMessageInput => ({
  organisationName: 'Harbour School',
  recipientEmail: 'ada@example.com',
  inviteUrl: URL,
  expiresInDays: 7,
  joining: { roles: [], secondStep: false, choosesPassword: true },
  ...changes,
});
const count = (text: string, part: string): number => text.split(part).length - 1;
/** What a person can read in the HTML: no tags, attributes, comments or styles. */
const visible = (html: string): string =>
  html.replace(/<style>[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ' ');
const HOSTILE = '<img src=x onerror=alert(1)> & "Sons"';

describe('the subject', () => {
  it('names the organisation', () => {
    expect(inviteMessage(input()).subject).toBe(
      "You've been invited to join the Harbour School learning platform",
    );
  });

  it('never names the person who invited', () => {
    expect(inviteMessage(input({ inviterName: 'Priya Shah' })).subject).not.toContain('Priya');
  });

  it('does not say learning platform twice', () => {
    const { subject, html } = inviteMessage(input({ organisationName: 'Acme Learning Platform' }));
    expect(subject).toBe("You've been invited to join the Acme Learning Platform");
    expect(html).toContain('>Acme Learning Platform</strong>.</p>');
  });

  it('does not say "the" twice', () => {
    const { subject, html } = inviteMessage(input({ organisationName: 'The Acme School' }));
    expect(subject).toBe("You've been invited to join The Acme School learning platform");
    expect(html).not.toMatch(/the (<strong[^>]*>)?The Acme/);
  });

  it('stays one line whatever the organisation is called', () => {
    const { subject } = inviteMessage(input({ organisationName: 'Acme\r\nBcc: x@example.com' }));
    expect(subject).toBe(
      "You've been invited to join the Acme Bcc: x@example.com learning platform",
    );
  });
});

interface Case {
  name: string;
  changes: Partial<InviteMessageInput>;
  html: string[];
  notHtml: string[];
  text: string[];
}

const CASES: Case[] = [
  {
    name: 'the defaults',
    changes: {},
    html: [
      'You&#39;ve been invited to join the <strong',
      '>Harbour School</strong> learning platform.</p>',
      `bgcolor="${MAIL_THEME.primary}"`,
      'Sign in with ada@example.com.',
      'This link expires in 7 days.',
      'Button not working? <a href=',
      '>Open this link</a>',
      'Accept your invitation to the Harbour School learning platform.',
    ],
    notHtml: ['<img', '>Harbour School</p>'],
    text: [
      "You've been invited to join the Harbour School learning platform.",
      'This link expires in 7 days.',
    ],
  },
  {
    name: 'an inviter',
    changes: { inviterName: 'Priya Shah' },
    html: ['Priya Shah invited you to join the <strong'],
    notHtml: ['You&#39;ve been invited'],
    text: ['Priya Shah invited you to join the Harbour School learning platform.'],
  },
  {
    name: 'a logo',
    changes: { logoUrl: 'https://lms.test/logo.png' },
    html: ['<img src="https://lms.test/logo.png" alt="Harbour School" height="32"'],
    notHtml: ['>Harbour School</p>'],
    text: [],
  },
  {
    name: 'a logo that is not a web address',
    changes: { logoUrl: 'javascript:alert(1)' },
    html: [],
    notHtml: ['<img', 'javascript:', '>Harbour School</p>'],
    text: [],
  },
  {
    name: 'a light brand colour',
    changes: { primaryColor: '#ffd400' },
    html: ['bgcolor="#FFD400"', 'color:#000000;text-decoration:none'],
    notHtml: [`bgcolor="${MAIL_THEME.primary}"`],
    text: [],
  },
  {
    name: 'a brand colour that is not a colour',
    changes: { primaryColor: 'red;background:url(https://elsewhere.example.com)' },
    html: [`bgcolor="${MAIL_THEME.primary}"`],
    notHtml: ['elsewhere.example.com'],
    text: [],
  },
  {
    name: 'a link that runs out tomorrow',
    changes: { expiresInDays: 1 },
    html: ['This link expires in 1 day.'],
    notHtml: ['1 days'],
    text: ['This link expires in 1 day.'],
  },
  {
    name: 'hostile characters in every name',
    changes: {
      organisationName: HOSTILE,
      inviterName: HOSTILE,
      recipientEmail: '"><b>@example.com',
    },
    html: [
      '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;Sons&quot;',
      'Sign in with &quot;&gt;&lt;b&gt;@example.com.',
    ],
    notHtml: ['<img', '<b>', 'onerror=alert(1)>'],
    text: [`${HOSTILE} invited you to join the ${HOSTILE} learning platform.`],
  },
];

describe.each(CASES)('an invite with $name', ({ changes, html, notHtml, text }) => {
  const mail = inviteMessage(input(changes));

  it('says what it should', () => {
    for (const part of html) {
      expect(mail.html).toContain(part);
    }
    for (const part of text) {
      expect(mail.text).toContain(part);
    }
  });

  it('holds nothing it should not', () => {
    for (const part of notHtml) {
      expect(mail.html).not.toContain(part);
    }
  });

  it('carries the link twice in the HTML, on the button and under the words below it, and once in the text', () => {
    expect(count(mail.html, URL)).toBe(2);
    expect(count(mail.html, `<a href="${URL}"`)).toBe(2);
    expect(count(mail.text, URL)).toBe(1);
  });

  it('shows no address of a page to whoever reads the HTML', () => {
    expect(visible(mail.html)).toContain('Accept invitation');
    expect(visible(mail.html)).not.toMatch(/https?:/i);
  });

  it('loads nothing from anyone else: no web font, no script, no style sheet', () => {
    expect(mail.html).not.toMatch(/<link|<script|@import|@font-face|fonts\./i);
    expect(mail.html).toContain('font-family:Inter, Arial, Helvetica, sans-serif;');
  });
});

describe('the plain-text part', () => {
  it('says the same as the HTML, in the same order', () => {
    expect(inviteMessage(input({ inviterName: 'Priya Shah' })).text).toBe(
      [
        'Hi there,',
        'Priya Shah invited you to join the Harbour School learning platform.',
        "You're joining as a learner. Your courses and your progress will be in one place.",
        'Create a password, add your name, and you can start.',
        `Accept invitation:\n${URL}`,
        'Sign in with ada@example.com.\nThis link expires in 7 days.',
        "This is an automated message. Please do not reply. You're receiving this because you were invited to join Harbour School. If you weren't expecting it, you can ignore this email.",
      ].join('\n\n'),
    );
  });

  it('holds no markup', () => {
    expect(inviteMessage(input()).text).not.toMatch(/<[a-z!/]/i);
  });
});

describe('the colours', () => {
  it.each([undefined, '#10515A', '#FFD400', '#FFD6E7', '#0B1F3A', '#777777', '#fff', '#000'])(
    'keep the button, its hover shade, the name and the dark page readable for a primary colour of %s',
    (primary) => {
      const colours = inviteColours(primary);
      expect(contrast(colours.onButton, colours.button)).toBeGreaterThanOrEqual(READABLE);
      expect(contrast(colours.onHover, colours.hover)).toBeGreaterThanOrEqual(READABLE);
      expect(contrast(colours.hover, colours.button)).toBeGreaterThanOrEqual(NOTICEABLE);
      expect(contrast(colours.accent, MAIL_THEME.page)).toBeGreaterThanOrEqual(READABLE);
      expect(contrast(colours.accentOnDark, MAIL_THEME.darkPage)).toBeGreaterThanOrEqual(READABLE);
    },
  );

  it('uses the default teal as it is on the light page', () => {
    expect(inviteColours(undefined)).toMatchObject({
      button: MAIL_THEME.primary,
      onButton: '#FFFFFF',
      accent: MAIL_THEME.primary,
    });
  });

  it('takes the hover shade of the default teal from the design system', () => {
    expect(inviteColours(undefined)).toMatchObject({
      hover: MAIL_THEME.primaryHover,
      onHover: '#FFFFFF',
    });
    expect(inviteColours('#10515a').hover).toBe(MAIL_THEME.primaryHover);
  });

  it('gives an organisation’s own colour a hover shade of its own', () => {
    expect(inviteColours('#FFD400')).toMatchObject({ hover: '#C3A200', onHover: '#000000' });
  });
});

describe('the layout', () => {
  const { html } = inviteMessage(input());

  it('is one column of 600px at most, with a fixed wrapper for the program that needs one', () => {
    expect(html).toContain('max-width:600px');
    expect(html).toContain('<!--[if mso]><table role="presentation" width="600"');
    expect(html).toContain('padding:60px 40px 40px');
    expect(html).toContain('@media (max-width:600px){.pad{padding:30px 20px!important}}');
  });

  it('stops phones from resizing its text and one program from spacing its tables', () => {
    expect(html).toContain('body{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}');
    expect(html).toContain('table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}');
  });

  it('repaints for dark mode', () => {
    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html).toContain('@media (prefers-color-scheme:dark)');
  });

  it('keeps the default mail as it was', () => {
    expect(html).toMatchSnapshot();
  });
});
