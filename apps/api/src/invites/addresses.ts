import { NewPersonBody } from '@open-lms/contracts';

export interface Address {
  /** As it was typed, without the space around it. */
  typed: string;
  /** Left out when it is not an email address. */
  email?: string;
}

// The same rule as adding one person by hand, so an address means the same person either way.
const Email = NewPersonBody.shape.email;

/** Each different address once, in the order given. An entry of only space is dropped. */
export function readAddresses(entries: readonly string[]): Address[] {
  const seen = new Set<string>();
  const read: Address[] = [];
  for (const typed of entries.map((entry) => entry.trim())) {
    const parsed = Email.safeParse(typed);
    const key = parsed.success ? parsed.data : typed;
    if (typed !== '' && !seen.has(key)) {
      seen.add(key);
      read.push(parsed.success ? { typed, email: parsed.data } : { typed });
    }
  }
  return read;
}
