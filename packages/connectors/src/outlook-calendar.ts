import { outlook } from '@corsair-dev/outlook';
import { z } from 'zod';
import { catalogProvider, type CatalogSource } from './catalog.js';
import { linkAt, meetingWindow, parsed, readPages } from './recent.js';
import { titleOf } from './title.js';
import { type PersonalProvider } from './types.js';

const PAGE_SIZE = 100;
const DOMAINS = ['office365.com', 'office.com', 'outlook.com', 'live.com'];

const Event = z.object({
  id: z.string().regex(/^[\w=+/-]{1,500}$/),
  subject: z.string().nullish(),
  webLink: z.string().optional(),
  isCancelled: z.boolean().optional(),
  sensitivity: z.string().optional(),
  responseStatus: z.object({ response: z.string().optional() }).nullish(),
});
const Page = z.object({ value: z.array(Event), '@odata.nextLink': z.string().optional() });

const HIDDEN: ReadonlySet<string | undefined> = new Set(['private', 'confidential']);
const isShown = ({ isCancelled, sensitivity, responseStatus }: z.output<typeof Event>) =>
  !isCancelled && !HIDDEN.has(sensitivity) && responseStatus?.response !== 'declined';

const records: CatalogSource['records'] = async function* (read) {
  const { from, to } = meetingWindow();
  const query = {
    expand_recurring_events: true,
    start_datetime: from,
    end_datetime: to,
    // Who else is there, where, and the text are not asked for.
    select: ['id', 'subject', 'webLink', 'isCancelled', 'sensitivity', 'responseStatus'],
    orderby: ['start/dateTime'],
    top: PAGE_SIZE,
  };
  const events = readPages(async (from) => {
    const skip = Number(from ?? 0);
    const page = parsed(Page, await read('events.list', { ...query, skip }));
    return { items: page.value, next: page['@odata.nextLink'] && String(skip + PAGE_SIZE) };
  });
  for await (const event of events) {
    if (isShown(event)) {
      const { id, subject, webLink } = event;
      const title = titleOf(subject);
      yield { kind: 'meeting', id, title, url: linkAt(DOMAINS, webLink) };
    }
  }
};

/** The meetings around today in a person's own Outlook, without the private ones. */
export const outlookCalendarProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'outlook_calendar',
    name: 'Outlook Calendar',
    package: outlook({}),
    oauth: { scopes: ['offline_access', 'Calendars.ReadBasic'], unnamedScopes: ['offline_access'] },
    records,
  });
