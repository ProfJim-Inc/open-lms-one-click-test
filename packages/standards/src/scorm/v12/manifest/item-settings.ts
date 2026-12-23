import { isDecimalInRange, isString4096, isTimespan } from '../datatypes.js';
import { isOneOf, TIME_LIMIT_ACTIONS, type TimeLimitAction } from '../vocabulary.js';
import { attribute, type XmlElement } from '../../shared/xml.js';
import { adlElement, type ItemSource } from './namespaces.js';
import {
  type Scorm12Item,
  type Scorm12Prerequisites,
  type Scorm12Problems as Problems,
} from './types.js';

export type ItemSettings = Pick<
  Scorm12Item,
  'masteryScore' | 'maxTimeAllowed' | 'timeLimitAction' | 'dataFromLms' | 'prerequisites'
>;

function textOf(source: ItemSource, name: string): string | null {
  const text = adlElement(source, name)?.text ?? '';
  return text === '' ? null : text;
}

function masteryScore(source: ItemSource): number | null {
  const raw = textOf(source, 'masteryscore');
  if (raw === null || isDecimalInRange(raw, 0, 100)) {
    return raw === null ? null : Number(raw);
  }
  source.problems.warning(
    'invalid-mastery-score',
    `Item "${source.identifier}" has adlcp:masteryscore "${raw}", which is not a number from 0 to 100, so it is ignored.`,
    source.identifier,
  );
  return null;
}

function maxTimeAllowed(source: ItemSource): string | null {
  const raw = textOf(source, 'maxtimeallowed');
  if (raw === null || isTimespan(raw)) {
    return raw;
  }
  source.problems.warning(
    'invalid-max-time-allowed',
    `Item "${source.identifier}" has adlcp:maxtimeallowed "${raw}", which is not in the form HHHH:MM:SS.SS, so it is ignored.`,
    source.identifier,
  );
  return null;
}

function timeLimitAction(source: ItemSource): TimeLimitAction | null {
  const raw = textOf(source, 'timelimitaction');
  if (raw === null || isOneOf(TIME_LIMIT_ACTIONS, raw)) {
    return raw;
  }
  source.problems.warning(
    'invalid-time-limit-action',
    `Item "${source.identifier}" has adlcp:timelimitaction "${raw}", which is not one of the four allowed values, so it is ignored.`,
    source.identifier,
  );
  return null;
}

/** The format belongs to the SCO, so only indentation is removed. */
function dataFromLms(source: ItemSource): string | null {
  const exact = adlElement(source, 'datafromlms')?.exactText ?? '';
  const raw = exact === '' ? null : exact;
  if (raw !== null && !isString4096(raw)) {
    source.problems.warning(
      'data-from-lms-too-long',
      `Item "${source.identifier}" has adlcp:datafromlms longer than the 4096 characters cmi.launch_data allows.`,
      source.identifier,
    );
  }
  return raw;
}

function prerequisites(source: ItemSource): Scorm12Prerequisites | null {
  const element = adlElement(source, 'prerequisites');
  if (element === undefined || element.exactText === '') {
    return null;
  }
  return { script: element.exactText, type: attribute(element, 'type') ?? null };
}

/** CAM 2.3.5.3.1.2.4 to 2.3.5.3.1.2.8: the ADL extensions an item may carry. */
export function readItemSettings(
  element: XmlElement,
  identifier: string,
  problems: Problems,
): ItemSettings {
  const source = { element, identifier, problems };
  return {
    masteryScore: masteryScore(source),
    maxTimeAllowed: maxTimeAllowed(source),
    timeLimitAction: timeLimitAction(source),
    dataFromLms: dataFromLms(source),
    prerequisites: prerequisites(source),
  };
}
