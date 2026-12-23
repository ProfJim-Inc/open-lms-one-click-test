import { checkActor } from './actor.js';
import { IRI, IRL, MEDIA_TYPE, SHA2 } from './formats.js';
import { checkLanguageMap } from './maps.js';
import { type Check, data } from './problems.js';
import {
  type Json,
  allowOnly,
  arrayAt,
  at,
  formatted,
  isPlainObject,
  item,
  objectAt,
  present,
  required,
  wrongType,
} from './shape.js';

const VERB = data('2.4.3');
const ATTACHMENT = data('2.4.11');
const AUTHORITY = data('2.4.9');
const ATTACHMENT_KEYS = [
  'usageType',
  'display',
  'description',
  'contentType',
  'length',
  'sha2',
  'fileUrl',
];
export const SIGNATURE_USAGE = 'http://adlnet.gov/expapi/attachments/signature';

/** A Verb (Data 2.4.3): an IRI id and an optional display. */
export function checkVerb(check: Check, path: string, value: unknown): void {
  const verb = objectAt(check, path, value);
  if (verb === undefined) {
    return;
  }
  allowOnly(check, path, verb, ['id', 'display'], VERB);
  if (required(check, path, verb, 'id', VERB)) {
    formatted(check, at(path, 'id'), verb['id'], IRI);
  }
  if (present(verb, 'display')) {
    checkLanguageMap(check, at(path, 'display'), verb['display']);
  }
}

function checkLength(check: Check, path: string, value: unknown): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    if (typeof value === 'number') {
      check.report(path, 'invalid-value', ATTACHMENT, 'length must be a whole number of octets.');
    } else {
      wrongType(check, path, 'a number', value);
    }
  }
}

function checkAttachment(check: Check, path: string, attachment: Json): void {
  allowOnly(check, path, attachment, ATTACHMENT_KEYS, ATTACHMENT);
  if (required(check, path, attachment, 'usageType', ATTACHMENT)) {
    formatted(check, at(path, 'usageType'), attachment['usageType'], IRI);
  }
  if (required(check, path, attachment, 'display', ATTACHMENT)) {
    checkLanguageMap(check, at(path, 'display'), attachment['display']);
  }
  if (present(attachment, 'description')) {
    checkLanguageMap(check, at(path, 'description'), attachment['description']);
  }
  if (required(check, path, attachment, 'contentType', ATTACHMENT)) {
    formatted(check, at(path, 'contentType'), attachment['contentType'], MEDIA_TYPE);
  }
  if (required(check, path, attachment, 'length', ATTACHMENT)) {
    checkLength(check, at(path, 'length'), attachment['length']);
  }
  if (required(check, path, attachment, 'sha2', ATTACHMENT)) {
    formatted(check, at(path, 'sha2'), attachment['sha2'], SHA2);
  }
  if (present(attachment, 'fileUrl')) {
    formatted(check, at(path, 'fileUrl'), attachment['fileUrl'], IRL);
  }
}

/** Attachment metadata (Data 2.4.11). Returns true when one of them is a signature (Data 2.6). */
export function checkAttachments(check: Check, path: string, value: unknown): boolean {
  let signed = false;
  arrayAt(check, path, value)?.forEach((entry, index) => {
    const attachment = objectAt(check, item(path, index), entry);
    if (attachment !== undefined) {
      checkAttachment(check, item(path, index), attachment);
      signed ||= attachment['usageType'] === SIGNATURE_USAGE;
    }
  });
  return signed;
}

/**
 * The authority (Data 2.4.9): an Agent, or for three-legged OAuth a Group of exactly two Agents.
 * The LRS overwrites it from the credentials, so only its shape is checked here.
 */
export function checkAuthority(check: Check, path: string, value: unknown): void {
  checkActor(check, path, value);
  const members = isPlainObject(value) ? value['member'] : undefined;
  if (
    isPlainObject(value) &&
    value['objectType'] === 'Group' &&
    (!Array.isArray(members) || members.length !== 2)
  ) {
    check.report(
      path,
      'not-allowed',
      AUTHORITY,
      'A Group as authority must have exactly two members.',
    );
  }
}
