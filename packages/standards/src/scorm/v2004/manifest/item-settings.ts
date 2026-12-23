import { attribute, type XmlElement } from '../../shared/xml.js';
import { isRealInRange } from '../datatypes.js';
import { isDuration } from '../duration.js';
import { isLongerThan } from '../runtime/values.js';
import { HIDE_LMS_UI, type HideLmsUi, isOneOf, TIME_LIMIT_ACTIONS } from '../vocabulary.js';
import { objectiveIds, primaryObjective } from './item-objectives.js';
import { flagOf, type ItemSource, type NumberRule, numberOf } from './item-source.js';
import { ADLCP, ADLNAV, childIn, childrenIn, IMSSS, isIn } from './namespaces.js';
import { type Scorm2004CompletionThreshold, type Scorm2004ItemSettings } from './types.js';

// RTE 4.2.10: cmi.launch_data holds at least 4000 characters.
const LAUNCH_DATA_LENGTH = 4000;
const BAD_THRESHOLD = 'invalid-completion-threshold';
const PROGRESS: Omit<NumberRule, 'name'> = { min: 0, max: 1, fallback: 1, code: BAD_THRESHOLD };

/** An xs:string in adlcp_v1p3.xsd: the SCO gets it as written, white space and all. */
function dataFromLms(source: ItemSource): string | null {
  const exact = childIn(source, source.element, ADLCP, 'dataFromLMS')?.rawText ?? '';
  if (isLongerThan(exact, LAUNCH_DATA_LENGTH)) {
    source.problems.warning(
      'data-from-lms-too-long',
      `Item "${source.identifier}" has adlcp:dataFromLMS longer than the ${LAUNCH_DATA_LENGTH} characters cmi.launch_data must hold.`,
      source.identifier,
    );
  }
  return exact === '' ? null : exact;
}

function timeLimitAction(source: ItemSource): Scorm2004ItemSettings['timeLimitAction'] {
  const raw = childIn(source, source.element, ADLCP, 'timeLimitAction')?.text ?? '';
  if (raw === '' || isOneOf(TIME_LIMIT_ACTIONS, raw)) {
    return raw === '' ? null : raw;
  }
  source.problems.warning(
    'invalid-time-limit-action',
    `Item "${source.identifier}" has adlcp:timeLimitAction "${raw}", which is not one of the four allowed values, so it is ignored.`,
    source.identifier,
  );
  return null;
}

/** Editions before the 4th write the threshold as the element's value. */
function legacyThreshold(source: ItemSource, text: string): number | null {
  if (isRealInRange(text, 0, 1)) {
    return Number(text);
  }
  source.problems.warning(
    BAD_THRESHOLD,
    `Item "${source.identifier}" has adlcp:completionThreshold "${text}", which is not a number from 0 to 1, so it is ignored.`,
    source.identifier,
  );
  return null;
}

/** REQ_60.3 and REQ_60.4: the threshold is the element value, or minProgressMeasure when completedByMeasure is true. */
function completionThreshold(source: ItemSource): Scorm2004CompletionThreshold | null {
  const element = childIn(source, source.element, ADLCP, 'completionThreshold');
  if (element === undefined) {
    return null;
  }
  const raw = ['completedByMeasure', 'minProgressMeasure', 'progressWeight'].map((name) =>
    attribute(element, name),
  );
  const byMeasure = flagOf(source, raw[0], 'completedByMeasure', BAD_THRESHOLD);
  const minProgressMeasure = numberOf(source, raw[1], { ...PROGRESS, name: 'minProgressMeasure' });
  const progressWeight = numberOf(source, raw[2], { ...PROGRESS, name: 'progressWeight' });
  let threshold = byMeasure ? minProgressMeasure : null;
  if (element.text !== '' && raw.some((value) => value !== undefined)) {
    source.problems.warning(
      'completion-threshold-conflict',
      `Item "${source.identifier}" gives adlcp:completionThreshold both a value and attributes. The attributes are used.`,
      source.identifier,
    );
  } else if (element.text !== '') {
    threshold = legacyThreshold(source, element.text);
  }
  return { threshold, completedByMeasure: byMeasure, minProgressMeasure, progressWeight };
}

/** REQ_70.3: cmi.max_time_allowed comes from attemptAbsoluteDurationLimit. */
function maxTimeAllowed(source: ItemSource, sequencing: readonly XmlElement[]): string | null {
  const limits = sequencing.find((element) => isIn(element, IMSSS, 'limitConditions'));
  const written = (limits && attribute(limits, 'attemptAbsoluteDurationLimit'))?.trim() ?? '';
  // An xs:duration may have more decimals of a second than the two of a timeinterval.
  const raw = written.replace(/(\.\d{2})\d+S$/, (_all, kept: string) => `${kept}S`);
  if (raw === '' || isDuration(raw)) {
    return raw === '' ? null : raw;
  }
  source.problems.warning(
    'invalid-duration-limit',
    `Item "${source.identifier}" has attemptAbsoluteDurationLimit "${raw}", which is not a duration such as PT1H30M, so it is ignored.`,
    source.identifier,
  );
  return null;
}

function hideLmsUi(source: ItemSource): HideLmsUi[] {
  const presentation = childIn(source, source.element, ADLNAV, 'presentation');
  const navigation = presentation && childIn(source, presentation, ADLNAV, 'navigationInterface');
  const hidden = new Set<HideLmsUi>();
  for (const { text } of navigation ? childrenIn(source, navigation, ADLNAV, 'hideLMSUI') : []) {
    if (isOneOf(HIDE_LMS_UI, text)) {
      hidden.add(text);
    } else {
      source.problems.warning(
        'invalid-hide-lms-ui',
        `Item "${source.identifier}" has adlnav:hideLMSUI "${text}", which is not a control the LMS can hide, so it is ignored.`,
        source.identifier,
      );
    }
  }
  return [...hidden];
}

/** What SCORM 2004 adds to an item. `sequencing` holds the sequencing elements in effect for it. */
export function readItemSettings(
  source: ItemSource,
  sequencing: readonly XmlElement[],
): Scorm2004ItemSettings {
  const objectives = sequencing.filter((element) => isIn(element, IMSSS, 'objectives'));
  return {
    dataFromLms: dataFromLms(source),
    timeLimitAction: timeLimitAction(source),
    completionThreshold: completionThreshold(source),
    primaryObjective: primaryObjective(source, objectives),
    objectiveIds: objectiveIds(source, objectives),
    maxTimeAllowed: maxTimeAllowed(source, sequencing),
    hideLmsUi: hideLmsUi(source),
  };
}
