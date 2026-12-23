import { hexColour, hoverShade, readableOn, textOn } from './colour.js';
import { oneLine, webUrl } from './escape.js';
import { inviteHtml, type InviteColours, type InviteWords } from './invite-html.js';
import { joiningLines, type Joining } from './invite-role.js';
import { sentenceText } from './sentence.js';
import { MAIL_THEME } from './theme.js';

export interface InviteMessageInput {
  organisationName: string;
  /** An http(s) image. */
  logoUrl?: string;
  /** The organisation's own colour as #rgb or #rrggbb. Anything else keeps the default. */
  primaryColor?: string;
  recipientEmail: string;
  inviterName?: string;
  inviteUrl: string;
  expiresInDays: number;
  joining: Joining;
}

export interface MailContent {
  subject: string;
  html: string;
  text: string;
}

const expiryLine = (days: number): string =>
  `This link expires in ${days} ${days === 1 ? 'day' : 'days'}.`;

// Some organisations already call themselves one.
const platformOf = (organisationName: string): string =>
  /\blearning platform$/i.test(organisationName) ? '' : ' learning platform';

// Others have the word in their name.
const articleOf = (organisationName: string): string =>
  /^the\b/i.test(organisationName) ? '' : 'the ';

function wordsOf(input: InviteMessageInput): InviteWords {
  const organisationName = oneLine(input.organisationName);
  const inviter = oneLine(input.inviterName ?? '');
  const platform = platformOf(organisationName);
  const the = articleOf(organisationName);
  return {
    title: organisationName,
    preheader: `Accept your invitation to ${the}${organisationName}${platform}.`,
    greeting: 'Hi there,',
    message: {
      before: `${inviter ? `${inviter} invited you` : "You've been invited"} to join ${the}`,
      strong: organisationName,
      after: `${platform}.`,
    },
    details: joiningLines(input.joining),
    button: 'Accept invitation',
    signIn: `Sign in with ${oneLine(input.recipientEmail)}.`,
    expires: expiryLine(input.expiresInDays),
    fallback: { question: 'Button not working?', link: 'Open this link' },
    footer: [
      'This is an automated message. Please do not reply.',
      `You're receiving this because you were invited to join ${organisationName}.`,
      "If you weren't expecting it, you can ignore this email.",
    ],
  };
}

export function inviteColours(primaryColor: string | undefined): InviteColours {
  const button = hexColour(primaryColor) ?? MAIL_THEME.primary;
  // The default has its hover colour in the design system; any other colour takes the same step.
  const hover = button === MAIL_THEME.primary ? MAIL_THEME.primaryHover : hoverShade(button);
  return {
    button,
    onButton: textOn(button),
    hover,
    onHover: textOn(hover),
    accent: readableOn(button, MAIL_THEME.page),
    accentOnDark: readableOn(button, MAIL_THEME.darkPage),
  };
}

function inviteText(words: InviteWords, inviteUrl: string): string {
  return [
    words.greeting,
    ...[words.message, ...words.details].map(sentenceText),
    `${words.button}:\n${inviteUrl}`,
    `${words.signIn}\n${words.expires}`,
    words.footer.join(' '),
  ].join('\n\n');
}

/** The subject, the HTML and the plain text of an invite. Pure: the same input, the same mail. */
export function inviteMessage(input: InviteMessageInput): MailContent {
  const words = wordsOf(input);
  const { title } = words;
  return {
    // Never a person's name: a subject is shown in places the mail itself is not.
    subject: `You've been invited to join ${articleOf(title)}${title}${platformOf(title)}`,
    html: inviteHtml(words, inviteColours(input.primaryColor), {
      inviteUrl: input.inviteUrl,
      logoUrl: webUrl(input.logoUrl),
    }),
    text: inviteText(words, input.inviteUrl),
  };
}
