import { isIri } from '../../xapi/formats/iri.js';
import { refuse } from './input.js';

export type Cmi5ObjectKind = 'au' | 'block' | 'course';

export interface Cmi5ActivityIdInput {
  /**
   * An IRI the LMS owns, unique to one import of one course: the caller puts the organisation and the
   * course in it, so two courses that reuse a publisher id never share activity ids.
   */
  base: string;
  /** The id from the course structure. */
  publisherId: string;
  kind?: Cmi5ObjectKind;
}

/**
 * The activity id the LMS gives an AU (8.1.5), or the object id of the block or course it writes
 * satisfied statements about (9.4). The same input always gives the same id. It is never the
 * publisher id: the encoded publisher id alone is at least as long as the publisher id.
 */
export function cmi5ActivityId({ base, publisherId, kind = 'au' }: Cmi5ActivityIdInput): string {
  if (!isIri(base) || /[?#]/.test(base)) {
    refuse(`The activity id base "${base}" must be an absolute IRI without a query or fragment.`);
  }
  if (publisherId === '') {
    refuse('The publisher id must not be empty.');
  }
  let encoded: string;
  try {
    encoded = encodeURIComponent(publisherId);
  } catch {
    refuse('The publisher id is not valid Unicode text.');
  }
  return `${base.replace(/\/+$/, '')}/${kind}/${encoded}`;
}
