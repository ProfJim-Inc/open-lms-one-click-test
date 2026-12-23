import { remembered } from '../../shared/remembered.js';
import { isOwnAttribute, type XmlElement } from '../../shared/xml.js';
import { isReal } from '../datatypes.js';
import { ADLSEQ, IMSSS, isIn } from './namespaces.js';
import { type UnenforcedFeature } from './types.js';

type Default = boolean | number | string;

interface Feature {
  code: UnenforcedFeature;
  namespace: string;
  /** Local name of the element that declares it. */
  element: string;
  /** How the warning names it. */
  text: string;
  /** The attribute values that change nothing. Any other of its own, or any child, declares it. */
  defaults: Readonly<Record<string, Default>>;
}

const TRUE = new Set(['true', '1']);
const FALSE = new Set(['false', '0']);
const ALWAYS = 'always';
const NEVER = 'never';

// Defaults are those of the IMS Simple Sequencing and ADL sequencing schemas.
const FEATURES: readonly Feature[] = [
  {
    code: 'control-mode-not-enforced',
    namespace: IMSSS,
    element: 'controlMode',
    text: 'a control mode other than free choice (imsss:controlMode)',
    defaults: {
      choice: true,
      choiceExit: true,
      flow: false,
      forwardOnly: false,
      useCurrentAttemptObjectiveInfo: true,
      useCurrentAttemptProgressInfo: true,
    },
  },
  {
    code: 'sequencing-rules-not-enforced',
    namespace: IMSSS,
    element: 'sequencingRules',
    text: 'sequencing rules (imsss:sequencingRules)',
    defaults: {},
  },
  {
    code: 'limit-conditions-not-enforced',
    namespace: IMSSS,
    element: 'limitConditions',
    text: 'limit conditions (imsss:limitConditions)',
    defaults: {},
  },
  {
    code: 'rollup-rules-not-enforced',
    namespace: IMSSS,
    element: 'rollupRules',
    text: 'rollup rules (imsss:rollupRules)',
    defaults: {
      rollupObjectiveSatisfied: true,
      rollupProgressCompletion: true,
      objectiveMeasureWeight: 1,
    },
  },
  {
    code: 'randomization-not-enforced',
    namespace: IMSSS,
    element: 'randomizationControls',
    text: 'selection or reordering of its children (imsss:randomizationControls)',
    defaults: { randomizationTiming: NEVER, selectionTiming: NEVER, reorderChildren: false },
  },
  {
    code: 'delivery-controls-not-enforced',
    namespace: IMSSS,
    element: 'deliveryControls',
    text: 'delivery controls (imsss:deliveryControls)',
    defaults: { tracked: true, completionSetByContent: false, objectiveSetByContent: false },
  },
  {
    code: 'constrained-choice-not-enforced',
    namespace: ADLSEQ,
    element: 'constrainedChoiceConsiderations',
    text: 'constrained choice (adlseq:constrainedChoiceConsiderations)',
    defaults: { preventActivation: false, constrainChoice: false },
  },
  {
    code: 'rollup-considerations-not-enforced',
    namespace: ADLSEQ,
    element: 'rollupConsiderations',
    text: 'rollup considerations (adlseq:rollupConsiderations)',
    defaults: {
      requiredForSatisfied: ALWAYS,
      requiredForNotSatisfied: ALWAYS,
      requiredForCompleted: ALWAYS,
      requiredForIncomplete: ALWAYS,
      measureSatisfactionIfActive: true,
    },
  },
];

function isDefault(raw: string, expected: Default): boolean {
  const value = raw.trim();
  if (typeof expected === 'boolean') {
    return (expected ? TRUE : FALSE).has(value);
  }
  if (typeof expected === 'number') {
    return isReal(value) && Number(value) === expected;
  }
  return value === expected;
}

function declares(element: XmlElement, defaults: Readonly<Record<string, Default>>): boolean {
  if (element.children.length > 0) {
    return true;
  }
  for (const [name, value] of element.attributes) {
    if (name.startsWith('xmlns') || !isOwnAttribute(element, name)) {
      continue;
    }
    const expected = defaults[name.slice(name.lastIndexOf(':') + 1)];
    if (expected === undefined || !isDefault(value, expected)) {
      return true;
    }
  }
  return false;
}

// Both schemas have objectives with a mapInfo inside: ADL's adds more values to share.
function isInEither(element: XmlElement, name: string): boolean {
  return isIn(element, IMSSS, name) || isIn(element, ADLSEQ, name);
}

function hasMap(element: XmlElement): boolean {
  return isInEither(element, 'mapInfo') || element.children.some(hasMap);
}

const holdsMap = remembered(hasMap);

export interface Declared {
  code: UnenforcedFeature;
  text: string;
}

/** The unenforced features among the sequencing elements in effect. */
export function declaredFeatures(inEffect: readonly XmlElement[]): Declared[] {
  const found: Declared[] = [];
  for (const feature of FEATURES) {
    const elements = inEffect.filter((element) =>
      isIn(element, feature.namespace, feature.element),
    );
    if (elements.some((element) => declares(element, feature.defaults))) {
      found.push({ code: feature.code, text: feature.text });
    }
  }
  if (inEffect.some((element) => isInEither(element, 'objectives') && holdsMap(element))) {
    found.push({
      code: 'objective-maps-not-enforced',
      text: 'objectives mapped to shared global objectives (mapInfo)',
    });
  }
  return found;
}
