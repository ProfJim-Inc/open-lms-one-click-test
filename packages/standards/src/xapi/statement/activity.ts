import { IRI, IRL } from './formats.js';
import { checkExtensions, checkLanguageMap } from './maps.js';
import { type Check, data } from './problems.js';
import {
  type Json,
  allowOnly,
  arrayAt,
  at,
  formatted,
  item,
  objectAt,
  oneOf,
  present,
  required,
  typed,
} from './shape.js';

export const INTERACTION_TYPES = [
  'true-false',
  'choice',
  'fill-in',
  'long-fill-in',
  'matching',
  'performance',
  'sequencing',
  'likert',
  'numeric',
  'other',
] as const;

const COMPONENT_LISTS = ['choices', 'scale', 'source', 'target', 'steps'] as const;
const DEFINITION_KEYS = [
  'name',
  'description',
  'type',
  'moreInfo',
  'extensions',
  'interactionType',
  'correctResponsesPattern',
  ...COMPONENT_LISTS,
];
const ACTIVITY = data('2.4.4.1');

function checkComponents(check: Check, path: string, value: unknown): void {
  const components = arrayAt(check, path, value);
  const seen = new Set<string>();
  components?.forEach((entry, index) => {
    const componentPath = item(path, index);
    const component = objectAt(check, componentPath, entry);
    if (component === undefined) {
      return;
    }
    allowOnly(check, componentPath, component, ['id', 'description'], ACTIVITY);
    if (present(component, 'description')) {
      checkLanguageMap(check, at(componentPath, 'description'), component['description']);
    }
    const id = component['id'];
    if (
      !required(check, componentPath, component, 'id', ACTIVITY) ||
      !typed(check, at(componentPath, 'id'), id, 'string')
    ) {
      return;
    }
    if (seen.has(id as string)) {
      check.report(
        at(componentPath, 'id'),
        'duplicate',
        ACTIVITY,
        'Interaction component ids must be distinct.',
      );
    }
    seen.add(id as string);
  });
}

function checkPattern(check: Check, path: string, value: unknown): void {
  arrayAt(check, path, value)?.forEach((entry, index) =>
    typed(check, item(path, index), entry, 'string'),
  );
}

/**
 * Interaction properties (Data 2.4.4.1, Interaction Activities). Which component lists suit which
 * interaction type, and the response pattern syntax, are left alone: the LRS only MAY check them.
 */
function checkInteraction(check: Check, path: string, definition: Json): void {
  const interactionKeys = ['correctResponsesPattern', ...COMPONENT_LISTS].filter((key) =>
    present(definition, key),
  );
  if (present(definition, 'interactionType')) {
    oneOf(
      check,
      at(path, 'interactionType'),
      definition['interactionType'],
      INTERACTION_TYPES,
      ACTIVITY,
    );
  } else if (interactionKeys.length > 0) {
    check.report(
      at(path, 'interactionType'),
      'missing-property',
      ACTIVITY,
      'Interaction properties need an interactionType.',
    );
  }
  if (present(definition, 'correctResponsesPattern')) {
    checkPattern(check, at(path, 'correctResponsesPattern'), definition['correctResponsesPattern']);
  }
  for (const list of COMPONENT_LISTS) {
    if (present(definition, list)) {
      checkComponents(check, at(path, list), definition[list]);
    }
  }
}

function checkDefinition(check: Check, path: string, value: unknown): void {
  const definition = objectAt(check, path, value);
  if (definition === undefined) {
    return;
  }
  allowOnly(check, path, definition, DEFINITION_KEYS, ACTIVITY);
  for (const key of ['name', 'description']) {
    if (present(definition, key)) {
      checkLanguageMap(check, at(path, key), definition[key]);
    }
  }
  if (present(definition, 'type')) {
    formatted(check, at(path, 'type'), definition['type'], IRI);
  }
  if (present(definition, 'moreInfo')) {
    formatted(check, at(path, 'moreInfo'), definition['moreInfo'], IRL);
  }
  if (present(definition, 'extensions')) {
    checkExtensions(check, at(path, 'extensions'), definition['extensions']);
  }
  checkInteraction(check, path, definition);
}

/** An Activity (Data 2.4.4.1): an IRI id and an optional definition. */
export function checkActivity(check: Check, path: string, value: unknown): void {
  const activity = objectAt(check, path, value);
  if (activity === undefined) {
    return;
  }
  allowOnly(check, path, activity, ['objectType', 'id', 'definition'], ACTIVITY);
  if (present(activity, 'objectType')) {
    oneOf(check, at(path, 'objectType'), activity['objectType'], ['Activity'], ACTIVITY);
  }
  if (required(check, path, activity, 'id', ACTIVITY)) {
    formatted(check, at(path, 'id'), activity['id'], IRI);
  }
  if (present(activity, 'definition')) {
    checkDefinition(check, at(path, 'definition'), activity['definition']);
  }
}
