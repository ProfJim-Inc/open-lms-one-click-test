import { remembered } from '../../shared/remembered.js';
import { attribute, type XmlElement } from '../../shared/xml.js';
import { isIdentifier } from '../datatypes.js';
import { RECORDS } from '../runtime/limits.js';
import { flagOf, type ItemSource, numberOf } from './item-source.js';
import { childIn, childrenIn, IMSSS } from './namespaces.js';
import { type Scorm2004PrimaryObjective } from './types.js';

function objectiveId(element: XmlElement): string | null {
  const id = attribute(element, 'objectiveID')?.trim() ?? '';
  return id === '' ? null : id;
}

/** REQ_74.3: the passing score is minNormalizedMeasure, 1.0 by default, when satisfiedByMeasure is true. */
export function primaryObjective(
  source: ItemSource,
  objectives: readonly XmlElement[],
): Scorm2004PrimaryObjective | null {
  const element = objectives.flatMap((group) =>
    childrenIn(source, group, IMSSS, 'primaryObjective'),
  )[0];
  if (element === undefined) {
    return null;
  }
  const satisfiedByMeasure = flagOf(
    source,
    attribute(element, 'satisfiedByMeasure'),
    'satisfiedByMeasure',
    'invalid-satisfied-by-measure',
  );
  const minNormalizedMeasure = numberOf(
    source,
    childIn(source, element, IMSSS, 'minNormalizedMeasure')?.text,
    {
      name: 'imsss:minNormalizedMeasure',
      min: -1,
      max: 1,
      fallback: 1,
      code: 'invalid-min-normalized-measure',
    },
  );
  return {
    objectiveId: objectiveId(element),
    satisfiedByMeasure,
    minNormalizedMeasure,
    scaledPassingScore: satisfiedByMeasure ? minNormalizedMeasure : null,
  };
}

/** The ids that objectives declare, each once. */
const idsOf = remembered((elements: readonly XmlElement[]) => {
  const ids = elements.map(objectiveId).filter((id) => id !== null);
  return [...new Set(ids)];
});

/** REQ_72.3.3.1: the declared ids start cmi.objectives, so each must be a long_identifier_type. */
export function objectiveIds(source: ItemSource, objectives: readonly XmlElement[]): string[] {
  const declared = (name: string): string[] =>
    objectives.flatMap((group) => idsOf(childrenIn(source, group, IMSSS, name)));
  const ids = new Set<string>();
  for (const id of [...declared('primaryObjective'), ...declared('objective')]) {
    if (isIdentifier(id)) {
      ids.add(id);
      continue;
    }
    source.problems.warning(
      'invalid-objective-id',
      `Item "${source.identifier}" declares the objective id "${id}", which cannot be an id in cmi.objectives, so the SCO will not be given it.`,
      source.identifier,
    );
  }
  if (ids.size > RECORDS.objectives) {
    source.problems.warning(
      'too-many-objectives',
      `Item "${source.identifier}" declares ${ids.size} objectives. The SCO is given the first ${RECORDS.objectives}.`,
      source.identifier,
    );
  }
  return [...ids].slice(0, RECORDS.objectives);
}
