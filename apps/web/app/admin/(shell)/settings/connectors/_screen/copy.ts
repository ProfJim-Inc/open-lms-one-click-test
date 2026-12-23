import type { ConnectorChange } from '../_actions/change';
import type { Source } from './sources';

export type ShownChange = ConnectorChange | { kind: 'not_sent' };

const PROBLEMS: Readonly<Record<Exclude<ShownChange['kind'], 'done'>, string>> = {
  invalid: 'Enter the client ID and the client secret, without spaces.',
  refused: 'You can no longer change connectors. Ask another admin.',
  changed:
    'Someone else changed or removed this meanwhile, so nothing was done. Load the page again to see it as it is now.',
  signed_out: 'You were signed out, or your account changed. Load the page again.',
  unreachable: 'No answer came, so this may or may not be saved. Load the page again to see.',
  failed: 'Something went wrong and nothing was changed. Try again.',
  not_sent: 'The server could not be reached. Check your connection, then try again.',
};

export const problemText = ({ kind }: ShownChange): string | null =>
  kind === 'done' ? null : PROBLEMS[kind];

const READS: ReadonlyMap<string, string> = new Map([
  ['google_drive', 'Names of files they opened lately'],
  ['onedrive', 'Names of files that changed lately'],
  ['notion', 'Names of pages they picked'],
  ['google_calendar', 'Names of their meetings'],
  ['outlook_calendar', 'Names of their meetings'],
  ['jira', 'Names of issues they have, made or watch'],
  ['linear', 'Names of issues assigned to them'],
  ['github', 'Names of issues and pull requests they are part of'],
  ['salesforce', 'Names of accounts and deals they viewed lately'],
  ['hubspot', 'Names of deals and companies they own'],
]);

export const readsText = ({ id }: Source): string => READS.get(id) ?? 'Names and links only';

const people = (count: number): string => `${count} ${count === 1 ? 'person' : 'people'}`;

export const usedBy = ({ people: count }: Source): string =>
  count === 0 ? 'Nobody yet' : people(count);

export const addedText = ({ name }: Source): string => `${name} is added. Learners can connect it.`;

/** What removing it takes away, said before it is done. */
export function removeText({ name, people: count }: Source): string {
  const accounts =
    count === 0
      ? 'Nobody has connected an account yet.'
      : `${people(count)} will be disconnected, and what was read from their accounts is deleted here.`;
  return `Learners will no longer see ${name}. ${accounts} The client ID and secret are deleted too, so adding it again needs both, and people have to connect again.`;
}
