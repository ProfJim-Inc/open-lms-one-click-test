import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

const THEME = new URL('../../deploy/keycloak/themes/open-lms/login/', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, THEME), 'utf8');

/** What Keycloak's own stylesheets, PatternFly's, do to the parts that place the card. */
const PATTERNFLY = `
  *, ::before, ::after { box-sizing: border-box; }
  body, h1 { margin: 0; }
  .pf-v5-c-login { display: flex; align-items: center; justify-content: center; }
  .pf-v5-c-login__container { width: 100%; grid-template-areas: 'header' 'main'; }
  .pf-v5-c-login__header { grid-area: header; }
  .pf-v5-c-login__main { grid-area: main; align-self: start; }
`;

/** The name or logo and the lines under it, which every page has above its card. */
function header(): string {
  const [, text = ''] =
    /^loginTitleHtml=(.*)$/m.exec(read('messages/messages_en.properties')) ?? [];
  return text.replace('{0}', 'Northwind');
}

/**
 * Shows a page of Keycloak in the sign-in theme, without a Keycloak: the frame every page has,
 * around `body`. Only the place and size of the card are true to the real page.
 */
export async function showKeycloakPage(page: Page, body: string): Promise<void> {
  await page.setContent(`<!doctype html>
    <html class="login-pf" lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Sign in</title>
        <style>${PATTERNFLY}</style>
        <style>${read('resources/css/open-lms.css')}</style>
      </head>
      <body>
        <div class="pf-v5-c-login"><div class="pf-v5-c-login__container">
          <header id="kc-header" class="pf-v5-c-login__header">
            <div id="kc-header-wrapper">${header()}</div>
          </header>
          <main class="pf-v5-c-login__main">
            <div class="pf-v5-c-login__main-header"><h1 id="kc-page-title">Sign in</h1></div>
            <div class="pf-v5-c-login__main-body">${body}</div>
          </main>
        </div></div>
      </body>
    </html>`);
}
