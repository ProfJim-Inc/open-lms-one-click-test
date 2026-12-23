export interface FormPost {
  /** The tool's registered redirect address. */
  action: string;
  fields: Readonly<Record<string, string>>;
  /** Origins that may show the page in a frame; empty allows none. */
  frameAncestors: readonly string[];
}

export interface FormPostPage {
  html: string;
  /**
   * Only this script runs. No `form-action`: browsers apply it to the redirects a tool makes
   * after the post, and the exact match of the registered address already decides where it goes.
   */
  contentSecurityPolicy: string;
  /** Send all of these: the page holds the id_token, so it is neither kept nor referred on. */
  headers: Readonly<Record<string, string>>;
}

// The browser posts the form as soon as it is read; the noscript button covers the rest.
const SUBMIT = 'document.forms[0].submit();';
const FIELD_NAME = /^[a-z_]{1,64}$/;

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => ESCAPES[c]);

function webAddress(value: string): URL {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (url?.protocol !== 'https:' && url?.protocol !== 'http:') {
    throw new Error('lti: a form is only posted to an http(s) address');
  }
  return url;
}

// Anything but a bare origin could add a source to the policy or widen the one it names.
function originOnly(value: string): string {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (!url || url.origin === 'null' || url.origin !== value) {
    throw new Error('lti: a frame ancestor must be an origin, such as https://lms.example.com');
  }
  return value;
}

async function scriptHash(script: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script));
  return Buffer.from(digest).toString('base64');
}

function hiddenInputs(fields: FormPost['fields']): string {
  return Object.entries(fields)
    .map(([name, value]) => {
      if (!FIELD_NAME.test(name)) {
        throw new Error('lti: a form field name is lower-case letters and underscores');
      }
      return `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`;
    })
    .join('');
}

/** The page of an OIDC `form_post` response: it posts the id_token to the tool at once. */
export async function formPostPage(post: FormPost): Promise<FormPostPage> {
  const action = webAddress(post.action);
  const ancestors = post.frameAncestors.map(originOnly);
  const html = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Opening</title></head>',
    `<body><form method="post" action="${escapeHtml(action.href)}">`,
    hiddenInputs(post.fields),
    '<noscript><button type="submit">Continue</button></noscript></form>',
    `<script>${SUBMIT}</script></body></html>`,
  ].join('');
  const contentSecurityPolicy = [
    "default-src 'none'",
    `script-src 'sha256-${await scriptHash(SUBMIT)}'`,
    "base-uri 'none'",
    `frame-ancestors ${ancestors.length > 0 ? ancestors.join(' ') : "'none'"}`,
  ].join('; ');
  return {
    html,
    contentSecurityPolicy,
    headers: {
      'Content-Security-Policy': contentSecurityPolicy,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  };
}
