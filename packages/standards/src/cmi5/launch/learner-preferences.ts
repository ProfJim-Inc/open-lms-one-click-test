import { isLanguageTag } from '../../xapi/formats/language-tag.js';
import { isPlainObject } from '../../xapi/statement/shape.js';
import { refuse } from './input.js';

export type Cmi5AudioPreference = 'on' | 'off';

/** The `cmi5LearnerPreferences` agent profile document (11.0). */
export interface Cmi5LearnerPreferencesDocument {
  languagePreference: string;
  audioPreference: Cmi5AudioPreference;
}

export type Cmi5LearnerPreferencesResult =
  { ok: true; languages: string[]; audio: Cmi5AudioPreference } | { ok: false; problems: string[] };

function readLanguages(value: unknown, problems: string[]): string[] {
  if (typeof value !== 'string') {
    problems.push('languagePreference must be a string (11.0, 11.1).');
    return [];
  }
  if (value.trim() === '') {
    return [];
  }
  const tags = value.split(',').map((tag) => tag.trim());
  if (!tags.every(isLanguageTag)) {
    problems.push('languagePreference must be a comma-separated list of RFC 5646 tags (11.1).');
  }
  return tags;
}

function isAudio(value: unknown): value is Cmi5AudioPreference {
  return value === 'on' || value === 'off';
}

/**
 * Checks a learner preferences document an AU writes (11.0). Both properties are required; spaces
 * around the commas of the language list are allowed, and an empty list means no preference.
 */
export function checkCmi5LearnerPreferences(document: unknown): Cmi5LearnerPreferencesResult {
  if (!isPlainObject(document)) {
    return { ok: false, problems: ['The learner preferences must be a JSON object (11.0).'] };
  }
  const problems: string[] = [];
  const languages = readLanguages(document.languagePreference, problems);
  const audio = document.audioPreference;
  if (!isAudio(audio)) {
    problems.push('audioPreference must be "on" or "off" (11.2).');
  }
  return problems.length === 0 && isAudio(audio)
    ? { ok: true, languages, audio }
    : { ok: false, problems };
}

/** The document the LMS writes for a learner who has set no preference in the AU yet. */
export function defaultCmi5LearnerPreferences({
  languages = [],
  audio = 'on',
}: {
  languages?: readonly string[];
  audio?: Cmi5AudioPreference;
}): Cmi5LearnerPreferencesDocument {
  const invalid = languages.find((tag) => !isLanguageTag(tag));
  if (invalid !== undefined) {
    refuse(`"${invalid}" is not an RFC 5646 language tag (11.1).`);
  }
  return { languagePreference: languages.join(','), audioPreference: audio };
}
