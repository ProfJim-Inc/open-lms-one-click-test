import { type XmlElement } from '../../shared/xml.js';
import { isRealInRange } from '../datatypes.js';
import { type Scorm2004Problems as Problems, type Scorm2004WarningCode } from './types.js';

export interface ItemSource {
  element: XmlElement;
  identifier: string;
  problems: Problems;
}

export interface NumberRule {
  /** How the warning names the value. */
  name: string;
  min: number;
  max: number;
  fallback: number;
  code: Scorm2004WarningCode;
}

export const TRUE: ReadonlySet<string> = new Set(['true', '1']);
export const FALSE: ReadonlySet<string> = new Set(['false', '0']);

/** A boolean attribute, false when left out. Anything but true, false, 1 or 0 is reported. */
export function flagOf(
  source: ItemSource,
  raw: string | undefined,
  name: string,
  code: Scorm2004WarningCode,
): boolean {
  const value = raw?.trim() ?? '';
  if (value !== '' && !TRUE.has(value) && !FALSE.has(value)) {
    source.problems.warning(
      code,
      `Item "${source.identifier}" has ${name} "${value}", which is not true or false, so false is used.`,
      source.identifier,
    );
  }
  return TRUE.has(value);
}

/** A number from an attribute or element. A value outside the rule is reported and replaced. */
export function numberOf(source: ItemSource, raw: string | undefined, rule: NumberRule): number {
  const value = raw?.trim();
  if (value === undefined || value === '') {
    return rule.fallback;
  }
  if (isRealInRange(value, rule.min, rule.max)) {
    return Number(value);
  }
  source.problems.warning(
    rule.code,
    `Item "${source.identifier}" has ${rule.name} "${value}", which is not a number from ${rule.min} to ${rule.max}, so ${rule.fallback} is used.`,
    source.identifier,
  );
  return rule.fallback;
}
