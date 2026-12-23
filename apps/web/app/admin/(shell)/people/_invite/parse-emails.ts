import { INVITE_LIMITS, NewPersonBody } from '@open-lms/contracts';

/** The most addresses one invite can hold. */
export const EMAIL_LIMIT = INVITE_LIMITS.emails;

export interface ParsedEmails {
  /** Addresses the API will take, trimmed and in lower case, in the order typed. */
  valid: string[];
  /** What was typed that is not an address, as typed. */
  invalid: string[];
  /** How many times an address already in the list was typed again. */
  repeated: number;
  /** More addresses than one invite can hold. */
  tooMany: boolean;
}

// New lines, commas and semicolons end an entry; spaces do too, unless it names its address.
const ENTRY_ENDS = /[\n\r,;]+/;
const SPACES = /\s+/;
// A quoted display name can hold a comma, and is never the address.
const QUOTED_NAME = /"[^"]*"/g;
// The same while it is typed: its comma ends no entry before the closing quote is there either.
const QUOTED_OR_OPEN = /"[^"]*(?:"|$)/g;
// `Ana Lee <ana@example.org>`: the address is what the brackets hold; the rest is the name.
const BRACKETED = /<([^<>]*)>/g;

/** What was typed for each person: the bracketed address where one is given, else each word. */
function entriesOf(text: string): string[] {
  return text
    .replace(QUOTED_NAME, ' ')
    .split(ENTRY_ENDS)
    .flatMap((entry) => {
      const bracketed = [...entry.matchAll(BRACKETED)].map((match) => (match[1] ?? '').trim());
      return bracketed.length > 0 ? bracketed : entry.split(SPACES);
    })
    .filter((part) => part !== '');
}

/** The text without its last entry, which may be only half typed. */
export function finishedPart(text: string): string {
  return text.replace(QUOTED_OR_OPEN, ' ').split(ENTRY_ENDS).slice(0, -1).join('\n');
}

// The rule `POST /people` reads an email with, so the field and the API agree.
const Email = NewPersonBody.shape.email;

/** Reads the one field people paste a list of addresses into. */
export function parseEmails(text: string): ParsedEmails {
  const seen = new Set<string>();
  const read: ParsedEmails = { valid: [], invalid: [], repeated: 0, tooMany: false };
  for (const typed of entriesOf(text)) {
    const email = Email.safeParse(typed);
    const key = email.success ? email.data : typed.toLowerCase();
    if (seen.has(key)) {
      read.repeated += 1;
    } else {
      seen.add(key);
      (email.success ? read.valid : read.invalid).push(email.success ? email.data : typed);
    }
  }
  read.tooMany = seen.size > EMAIL_LIMIT;
  return read;
}
