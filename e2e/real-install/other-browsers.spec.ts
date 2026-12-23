import { devices, expect, test } from '@playwright/test';
import * as L from './parts/lessons';
import * as P from './parts/people';
import { bothSizes } from './parts/pictures';

const LESSONS = [
  [L.SCORM, 'scorm'],
  [L.CMI5, 'cmi5'],
] as const;

// Runs after install.spec.ts, which makes these courses and enrols these people.
for (const { name, engine, who, looks, prefs } of P.OTHER_BROWSERS) {
  for (const [title, standard] of LESSONS) {
    test(`${name}, ${standard}: leaves by the menu, comes back to the same page and finishes`, async ({
      playwright,
    }) => {
      const browser = await playwright[engine].launch({ firefoxUserPrefs: prefs });
      const page = await P.browserFor(browser, who, devices[looks]);
      await P.signIn(page, who, '/');
      const scripts: string[] = [];
      page.on('request', (asked) => {
        if (new URL(asked.url()).pathname.startsWith('/_lms/')) {
          scripts.push(asked.url());
        }
      });
      await L.readHalf(page, title, `${who.first}-${standard}`);
      // One after another they made people on a slow connection wait: SCORM's player is one file.
      expect(scripts).toHaveLength(standard === 'scorm' ? 1 : 0);
      await L.leaveByMenu(page);
      await L.carryOnAndFinish(page, title);
      await bothSizes(page, `${who.first}-${standard}-finished`);
      await browser.close();
      expect(P.problems).toEqual([]);
    });
  }
}
