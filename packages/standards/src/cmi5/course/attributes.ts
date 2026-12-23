import { type XmlElement } from '../../scorm/shared/xml.js';
import { LAUNCH_METHODS, type LaunchMethod, MOVE_ON_VALUES, type MoveOn } from '../vocabulary.js';
import { type CourseReader } from './reader.js';

// xs:decimal: no exponent, no hexadecimal, no Infinity.
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const MASTERY_DECIMALS = 4;

function enumerated<T extends string>(
  element: XmlElement,
  name: string,
  allowed: readonly T[],
  fallback: T,
): T | undefined {
  const written = element.attributes.get(name);
  if (written === undefined) {
    return fallback;
  }
  const trimmed = written.trim();
  return allowed.find((value) => value === trimmed);
}

/** `moveOn`, `NotApplicable` when absent (13.1.4, XSD default). */
export function readMoveOn(element: XmlElement, reader: CourseReader, id: string): MoveOn {
  const value = enumerated(element, 'moveOn', MOVE_ON_VALUES, 'NotApplicable');
  if (value === undefined) {
    reader.problems.error(
      'invalid-move-on',
      `moveOn must be one of ${MOVE_ON_VALUES.join(', ')}.`,
      id,
    );
    return 'NotApplicable';
  }
  return value;
}

/** `launchMethod`, `AnyWindow` when absent (13.1.4, XSD default). */
export function readLaunchMethod(
  element: XmlElement,
  reader: CourseReader,
  id: string,
): LaunchMethod {
  const value = enumerated(element, 'launchMethod', LAUNCH_METHODS, 'AnyWindow');
  if (value === undefined) {
    reader.problems.error(
      'invalid-launch-method',
      'launchMethod must be AnyWindow or OwnWindow.',
      id,
    );
    return 'AnyWindow';
  }
  return value;
}

function decimals(text: string): number {
  const fraction = text.split('.')[1] ?? '';
  return fraction.replace(/0+$/, '').length;
}

/**
 * `masteryScore`: an xs:decimal from 0 to 1 (13.1.4, XSD). More than four decimals is only a warning:
 * the prose asks for at most four (10.2.4) but the schema, which the LMS must accept (6.1), does not.
 */
export function readMasteryScore(
  element: XmlElement,
  reader: CourseReader,
  id: string,
): number | null {
  const written = element.attributes.get('masteryScore');
  if (written === undefined) {
    return null;
  }
  const trimmed = written.trim();
  const value = DECIMAL.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!(value >= 0 && value <= 1)) {
    reader.problems.error(
      'invalid-mastery-score',
      `masteryScore "${trimmed}" is not a decimal from 0 to 1.`,
      id,
    );
    return null;
  }
  if (decimals(trimmed) > MASTERY_DECIMALS) {
    reader.problems.warning(
      'mastery-score-precision',
      `masteryScore "${trimmed}" has more than four decimal places.`,
      id,
    );
  }
  return value;
}
