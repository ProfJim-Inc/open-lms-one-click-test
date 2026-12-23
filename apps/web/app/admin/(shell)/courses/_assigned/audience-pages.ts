import type { FoundPage } from '../../people/_pick/find';
import type { Audience, AudiencePlaces } from '../_actions/assign';

/** One of the two lists: what was read and not shown yet, and where the rest starts. */
interface Source {
  waiting: readonly Audience[];
  /** The place to read on from, or `skip` once the whole list was read. */
  at: AudiencePlaces['groups'];
}

/** Where a page of groups and teams together starts. */
export interface PageStart {
  groups: Source;
  units: Source;
}

const TOP: Source = { waiting: [], at: { after: null } };
export const FIRST_PAGE: PageStart = { groups: TOP, units: TOP };

const isDone = ({ waiting, at }: Source): boolean => waiting.length === 0 && at === 'skip';

/** What to ask for: only a list that could run out before the page is full. */
export function placesFor({ groups, units }: PageStart, size: number): AudiencePlaces {
  const placeOf = ({ waiting, at }: Source) => (waiting.length < size ? at : 'skip');
  return { groups: placeOf(groups), units: placeOf(units) };
}

function withRead(source: Source, asked: Source['at'], read: FoundPage<Audience>): Source {
  return asked === 'skip'
    ? source
    : {
        waiting: [...source.waiting, ...read.items],
        at: read.next === null ? 'skip' : { after: read.next },
      };
}

/** The start of a page with what was read for it. */
export function withAnswer(
  start: PageStart,
  asked: AudiencePlaces,
  answer: { groups: FoundPage<Audience>; units: FoundPage<Audience> },
): PageStart {
  return {
    groups: withRead(start.groups, asked.groups, answer.groups),
    units: withRead(start.units, asked.units, answer.units),
  };
}

/**
 * The first `size` of both lists by name. What does not fit waits for the next page, so nothing
 * is ever left out, even where the database and the browser order two names differently.
 */
export function takePage(
  { groups, units }: PageStart,
  size: number,
): { items: Audience[]; rest: PageStart; hasMore: boolean } {
  const items: Audience[] = [];
  const left = { groups: [...groups.waiting], units: [...units.waiting] };
  while (items.length < size) {
    const [group, unit] = [left.groups[0], left.units[0]];
    const groupFirst = group && (!unit || group.name.localeCompare(unit.name) <= 0);
    const next = (groupFirst ? left.groups : left.units).shift();
    if (!next) {
      break;
    }
    items.push(next);
  }
  const rest = {
    groups: { ...groups, waiting: left.groups },
    units: { ...units, waiting: left.units },
  };
  return { items, rest, hasMore: !isDone(rest.groups) || !isDone(rest.units) };
}
