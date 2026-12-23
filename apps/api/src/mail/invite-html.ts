import { escapeHtml } from './escape.js';
import { type Sentence } from './sentence.js';
import { MAIL_FONT, MAIL_THEME } from './theme.js';

/** The words of an invite, the same in the HTML and the plain-text part. */
export interface InviteWords {
  /** The page's title, and what a logo says where images are off. */
  title: string;
  preheader: string;
  greeting: string;
  message: Sentence;
  /** What to know before the button, a paragraph each. */
  details: Sentence[];
  button: string;
  signIn: string;
  expires: string;
  /** For a button that does nothing: a question, and the words that are the link. */
  fallback: { question: string; link: string };
  /** One sentence to a line. */
  footer: string[];
}

export interface InviteColours {
  /** The button's fill, and its text in a colour that reads on it. */
  button: string;
  onButton: string;
  /** The same pair under the pointer, where a mail program reads style sheets. */
  hover: string;
  onHover: string;
  /** The primary colour as text on the light page and on the dark one. */
  accent: string;
  accentOnDark: string;
}

export interface InviteLinks {
  inviteUrl: string;
  logoUrl?: string;
}

const T = MAIL_THEME;
const FONT = `font-family:${MAIL_FONT};`;
// A name or an address can be one long word; the second rule is for programs without the first.
const WRAP = 'overflow-wrap:anywhere;word-break:break-word;';
const BODY_TYPE = `${FONT}font-size:18px;line-height:28px;color:${T.ink};${WRAP}`;
const DETAIL_TYPE = `${FONT}font-size:16px;line-height:25px;color:${T.ink};${WRAP}`;
const HELPER_TYPE = `${FONT}font-size:14px;line-height:22px;color:${T.muted};${WRAP}`;
const FOOTER_TYPE = `${FONT}font-size:13px;line-height:20px;color:${T.muted};${WRAP}`;

// Mail programs ignore most of a style sheet; this part only repaints: under the pointer, on
// phones and for dark mode. A program that drops it shows the inline styles and loses nothing.
// The first two rules undo what a program adds by itself: larger text on a phone, gaps at tables.
const styles = (colours: InviteColours): string => `<style>
body{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}
.button:hover,.button:focus{background:${colours.hover}!important;color:${colours.onHover}!important}
@media (max-width:600px){.pad{padding:30px 20px!important}}
@media (prefers-color-scheme:dark){
.page{background:${T.darkPage}!important}
.ink{color:${T.darkInk}!important}
.muted{color:${T.darkMuted}!important}
.accent{color:${colours.accentOnDark}!important}
.hairline{border-top-color:${T.darkHairline}!important}
}
</style>`;

const logo = (words: InviteWords, logoUrl: string): string =>
  `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(words.title)}" height="32" style="display:block;height:32px;width:auto;border:0;margin:0 0 32px">`;

/** `mark` is what the bold words carry besides being bold. */
function sentence({ before, strong, after = '' }: Sentence, mark = ''): string {
  const bold = strong ? `<strong${mark}>${escapeHtml(strong)}</strong>` : '';
  return `${escapeHtml(before)}${bold}${escapeHtml(after)}`;
}

function message(words: InviteWords, colours: InviteColours): string {
  const accent = ` class="accent" style="color:${colours.accent}"`;
  return `<p class="ink" style="${BODY_TYPE}margin:0 0 16px">${escapeHtml(words.greeting)}</p>
<p class="ink" style="${BODY_TYPE}margin:0 0 24px">${sentence(words.message, accent)}</p>`;
}

const details = ({ details: lines }: InviteWords): string[] =>
  lines.map((line, at) => {
    const below = at === lines.length - 1 ? 24 : 16;
    return `<p class="ink" style="${DETAIL_TYPE}margin:0 0 ${below}px">${sentence(line)}</p>`;
  });

// An anchor in a one-cell table: the fill and the corners survive programs that drop padding.
function button(words: InviteWords, colours: InviteColours, inviteUrl: string): string {
  const link = `${FONT}display:inline-block;padding:14px 22px;font-size:16px;font-weight:600;line-height:1;color:${colours.onButton};text-decoration:none;border-radius:6px`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px"><tr>
<td bgcolor="${colours.button}" style="background:${colours.button};border-radius:6px"><a href="${escapeHtml(inviteUrl)}" class="button" style="${link}">${escapeHtml(words.button)}</a></td>
</tr></table>`;
}

// The words are the link: an address is long, and says nothing to whoever reads it.
function helper(words: InviteWords, colours: InviteColours, inviteUrl: string): string {
  const line = (html: string) => `<p class="muted" style="${HELPER_TYPE}margin:0">${html}</p>`;
  const link = `<a href="${escapeHtml(inviteUrl)}" class="accent" style="color:${colours.accent};font-weight:600;text-decoration:underline">${escapeHtml(words.fallback.link)}</a>`;
  return `${line(escapeHtml(words.signIn))}
${line(escapeHtml(words.expires))}
${line(`${escapeHtml(words.fallback.question)} ${link}`)}`;
}

const footer = (words: InviteWords): string =>
  `<div class="hairline" style="border-top:1px solid ${T.hairline};margin:50px 0 30px;font-size:0;line-height:0">&nbsp;</div>
<p class="muted" style="${FOOTER_TYPE}margin:0">${words.footer.map(escapeHtml).join('<br>')}</p>`;

const head = (words: InviteWords, colours: InviteColours): string => `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(words.title)}</title>
${styles(colours)}
</head>`;

// The first line a mail program shows next to the subject, and nowhere in the mail itself.
const preheader = (words: InviteWords): string =>
  `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(words.preheader)}</div>`;

/** One column, 600px at most, laid out with tables and inline styles so it reads with images off. */
export function inviteHtml(words: InviteWords, colours: InviteColours, links: InviteLinks): string {
  const column = [
    ...(links.logoUrl ? [logo(words, links.logoUrl)] : []),
    message(words, colours),
    ...details(words),
    button(words, colours, links.inviteUrl),
    helper(words, colours, links.inviteUrl),
    footer(words),
  ].join('\n');
  return `<!doctype html>
<html lang="en">
${head(words, colours)}
<body class="page" style="margin:0;padding:0;background:${T.page}">
${preheader(words)}
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${T.page}"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px"><tr>
<td class="pad" align="left" style="padding:60px 40px 40px;text-align:left">
${column}
</td>
</tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;
}
