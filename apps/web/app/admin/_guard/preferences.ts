import 'server-only';
import type { ShellLayout } from '@open-lms/maker-ui';
import { cookies, headers } from 'next/headers';
import { LAYOUT_COOKIE } from '../_ui/shell-model';
import { initialLayoutFrom } from './shell-data';

export interface ShellPreferences {
  initialLayout: ShellLayout;
}

/** Display choices the browser remembered. They pick what is drawn, never what is allowed. */
export async function readPreferences(): Promise<ShellPreferences> {
  const [store, requestHeaders] = await Promise.all([cookies(), headers()]);
  return {
    initialLayout: initialLayoutFrom(store.get(LAYOUT_COOKIE)?.value, {
      mobileHint: requestHeaders.get('sec-ch-ua-mobile'),
      userAgent: requestHeaders.get('user-agent'),
    }),
  };
}
