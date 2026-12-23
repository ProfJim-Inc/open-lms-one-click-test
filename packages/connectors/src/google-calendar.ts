import { googlecalendar } from '@corsair-dev/googlecalendar';
import { z } from 'zod';
import { catalogProvider, type CatalogSource } from './catalog.js';
import { linkAt, meetingWindow, parsed, readPages } from './recent.js';
import { titleOf } from './title.js';
import { type PersonalProvider } from './types.js';

const Events = z.object({
  nextPageToken: z.string().min(1).optional(),
  items: z.array(
    z.object({
      id: z.string().regex(/^[\w-]{1,1024}$/),
      summary: z.string().optional(),
      htmlLink: z.string().optional(),
      eventType: z.string().optional(),
      status: z.string().optional(),
      visibility: z.string().optional(),
      attendees: z
        .array(z.object({ self: z.boolean().optional(), responseStatus: z.string().optional() }))
        .optional(),
    }),
  ),
});
type Event = z.output<typeof Events>['items'][number];

const HIDDEN: ReadonlySet<string | undefined> = new Set(['private', 'confidential']);
// The others are birthdays, days out of office, focus time and where someone works.
const MEETINGS: ReadonlySet<string> = new Set(['default', 'fromGmail']);
const isShown = ({ eventType = 'default', status, visibility, attendees = [] }: Event) =>
  MEETINGS.has(eventType) &&
  status !== 'cancelled' &&
  !HIDDEN.has(visibility) &&
  !attendees.some(({ self, responseStatus }) => self && responseStatus === 'declined');

const records: CatalogSource['records'] = async function* (read) {
  const { from, to } = meetingWindow();
  const query = {
    calendarId: 'primary',
    timeMin: from,
    timeMax: to,
    singleEvents: true,
    orderBy: 'startTime',
    maxResults: 100,
    // Who else is there, where, and the description are not asked for.
    fields:
      'nextPageToken,items(id,summary,htmlLink,eventType,status,visibility,attendees(self,responseStatus))',
  };
  const events = readPages(async (pageToken) => {
    const page = parsed(Events, await read('events.getMany', { ...query, pageToken }));
    return { items: page.items, next: page.nextPageToken };
  });
  for await (const event of events) {
    if (isShown(event)) {
      const { id, summary, htmlLink } = event;
      yield { kind: 'meeting', id, title: titleOf(summary), url: linkAt(['google.com'], htmlLink) };
    }
  }
};

/** The meetings around today in a person's own Google Calendar, without the private ones. */
export const googleCalendarProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'google_calendar',
    name: 'Google Calendar',
    package: googlecalendar({}),
    oauth: {
      scopes: ['https://www.googleapis.com/auth/calendar.events.readonly'],
      revokeUrl: 'https://oauth2.googleapis.com/revoke',
    },
    records,
  });
