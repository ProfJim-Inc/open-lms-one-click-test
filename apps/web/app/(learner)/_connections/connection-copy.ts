import type { ConnectorState } from '@open-lms/contracts';
import type { ClientFailure } from '../_client/learner-api';
import type { Connector } from '../_learning/model';

const ABOUT: Readonly<Record<string, string>> = {
  google_drive:
    'Reads the names and links of files you opened in the last 90 days, never what is in them.',
  onedrive:
    'Reads the names and links of files that changed in the last 90 days, never what is in them.',
  notion: 'Reads the names and links of the pages you pick, never what is in them.',
  google_calendar: 'Reads the names and links of your meetings, never who is in them.',
  outlook_calendar: 'Reads the names and links of your meetings, never who is in them.',
  jira: 'Reads the names and links of issues you have, made or watch.',
  linear: 'Reads the names and links of issues assigned to you.',
  github: 'Reads the names and links of issues and pull requests you are part of.',
  salesforce: 'Reads the names and links of accounts and deals you viewed lately.',
  hubspot: 'Reads the names and links of deals and companies you own.',
};
const ABOUT_ANY = 'Reads names and links only, never what is in them.';

const aboutOf = (provider: string): string =>
  Object.hasOwn(ABOUT, provider) ? (ABOUT[provider] ?? ABOUT_ANY) : ABOUT_ANY;

/** The state in which all is well. */
export const CONNECTED = 'Connected';

/** The pictures in `public/connectors`. A theme draws something else for the others. */
const LOGOS: ReadonlySet<string> = new Set([
  'google_drive',
  'onedrive',
  'notion',
  'google_calendar',
  'outlook_calendar',
  'jira',
  'linear',
  'github',
  'salesforce',
  'hubspot',
]);
const logoOf = (provider: string): string =>
  `/connectors/${provider.replace('_calendar', '-calendar')}.svg`;

/** How a connection is doing, in the learner's words. */
function statusOf(item: ConnectorState): Pick<Connector, 'state' | 'detail'> {
  const { name, status, problem, records } = item;
  switch (status) {
    case 'not_connected':
      return { state: null, detail: null };
    case 'syncing':
      return { state: 'Reading', detail: 'The first read takes a minute or two.' };
    case 'connected':
      return {
        state: CONNECTED,
        detail: `${records} ${records === 1 ? 'name' : 'names'} kept, shown to you only.`,
      };
    case 'needs_reconnecting':
      return {
        state: 'Needs you',
        detail: `${name} no longer lets this app in. Connect again to keep it up to date.`,
      };
    case 'failed':
      return {
        state: 'Not up to date',
        detail:
          problem === 'app_refused'
            ? `${name} is not set up correctly here. Tell your admin.`
            : 'The last read did not work. It is tried again by itself.',
      };
  }
}

/** One of the person's own accounts, as the API tells it, in the shape every theme draws. */
export const connectorOf = (item: ConnectorState): Connector => ({
  id: item.provider,
  name: item.name,
  text: aboutOf(item.provider),
  logo: LOGOS.has(item.provider) ? logoOf(item.provider) : null,
  connected: item.status !== 'not_connected',
  reconnect: item.status === 'needs_reconnecting',
  reading: item.status === 'syncing',
  ...statusOf(item),
});

export const notConnected = (item: Connector): Connector => ({
  ...item,
  connected: false,
  reconnect: false,
  reading: false,
  state: null,
  detail: null,
});

/** Why a click did not work. The API's own words never reach the page, so these stand for them. */
export function startFailure({ code }: ClientFailure, name: string): string {
  return code === 'not_found'
    ? `${name} can no longer be connected here. Ask your admin.`
    : `${name} could not be opened. Try again.`;
}

export const removeFailure = (name: string): string =>
  `${name} could not be disconnected. Try again.`;

export function finishFailure({ code }: ClientFailure): string {
  switch (code) {
    case 'validation_failed':
      return 'The sign-in was not finished, or took too long. Connect again, and allow everything it asks for.';
    case 'conflict':
      return 'The sign-in is not set up correctly here. Tell your admin.';
    case 'not_found':
      return 'This account can no longer be connected here. Ask your admin.';
    default:
      return 'We could not reach your account just now. Wait a minute, then connect again.';
  }
}
