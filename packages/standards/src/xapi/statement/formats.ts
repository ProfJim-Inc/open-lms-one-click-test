import { parseDuration } from '../formats/duration.js';
import { isMailtoIri, isMediaType, isSha1Hex, isSha2Hex, isUuid } from '../formats/identifiers.js';
import { isIri, isUri } from '../formats/iri.js';
import { isLanguageTag } from '../formats/language-tag.js';
import { parseTimestamp } from '../formats/timestamp.js';
import { data } from './problems.js';
import { type FormatRule } from './shape.js';

const FORMATTING = data('2.2');

export const IRI: FormatRule = { clause: FORMATTING, name: 'an absolute IRI', test: isIri };
// xAPI asks for an IRL where the value should resolve; resolvability cannot be checked here.
export const IRL: FormatRule = { clause: FORMATTING, name: 'an absolute IRL', test: isIri };
export const UUID: FormatRule = {
  clause: data('4.4'),
  name: 'a UUID in standard form',
  test: isUuid,
};
export const LANGUAGE_TAG: FormatRule = {
  clause: FORMATTING,
  name: 'an RFC 5646 language tag',
  test: isLanguageTag,
};
export const MAILTO: FormatRule = {
  clause: data('2.4.2.3'),
  name: '"mailto:" and an email address',
  test: isMailtoIri,
};
export const SHA1: FormatRule = {
  clause: data('2.4.2.3'),
  name: 'the hex SHA-1 of a mailto IRI',
  test: isSha1Hex,
};
export const OPENID: FormatRule = { clause: data('2.4.2.3'), name: 'an absolute URI', test: isUri };
export const SHA2: FormatRule = {
  clause: data('2.4.11'),
  name: 'a hex SHA-2 digest',
  test: isSha2Hex,
};
export const MEDIA_TYPE: FormatRule = {
  clause: data('2.4.11'),
  name: 'an Internet media type',
  test: isMediaType,
};

/**
 * ISO 8601 (Data 4.5). An offset of -00:00 means "offset unknown" in RFC 3339 4.3, and ADL's
 * conformance suites for 1.0.3 and 2.0 both expect it to be refused.
 */
export const TIMESTAMP: FormatRule = {
  clause: data('4.5'),
  name: 'an ISO 8601 timestamp',
  test: (value) => {
    const parsed = parseTimestamp(value);
    return parsed !== undefined && !parsed.negativeZero;
  },
};

export const DURATION: FormatRule = {
  clause: data('4.6'),
  name: 'an ISO 8601 duration such as PT1H30M',
  test: (value) => parseDuration(value) !== undefined,
};
