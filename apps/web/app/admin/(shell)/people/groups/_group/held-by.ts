import { KEEPER_COPY } from '../_copy/groups';
import { keptBy } from './rules';

/** How a person is in a group: more than one source can hold them. */
export const heldBy = (sources: readonly string[]): string =>
  [...new Set(sources.map((source) => KEEPER_COPY[keptBy(source)].member))].join(', ');
