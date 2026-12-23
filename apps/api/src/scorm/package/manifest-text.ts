import { type PackageProblem, PackageRefused, refuse } from './problems.js';

// UTF-8 takes at most four bytes a character, so more bytes than this cannot pass the reader.
export const MAX_BYTES_PER_CHARACTER = 4;
const utf8 = new TextDecoder('utf-8', { fatal: true });

export function manifestText(bytes: Buffer, name: string): string {
  try {
    return utf8.decode(bytes);
  } catch {
    return refuse('manifest_invalid', `${name} is not UTF-8 text`, name);
  }
}

/** The author reads this, and can change the manifest only where the course was made. */
export function manifestTooLarge(name: string, maxLength: number): never {
  const allowed = maxLength.toLocaleString('en-US');
  return refuse(
    'manifest_too_large',
    `${name} is longer than the ${allowed} characters allowed. Export the course again with fewer files, or split it into smaller courses.`,
    name,
  );
}

/** The file part of a package href: without parameters or fragment, percent-decoded. */
export function fileOfHref(href: string): string {
  const path = href.split(/[?#]/u, 1)[0];
  const decoded = path.split('/').map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  });
  return decoded.join('/').normalize('NFC');
}

/** One thing a manifest's reader found wrong, whichever standard it reads. */
interface ReaderProblem {
  code: string;
  message: string;
  identifier?: string;
}

/** Refuses a package for what its manifest's reader reported. */
export function refuseManifest(
  errors: readonly ReaderProblem[],
  name: string,
  maxLength: number,
): never {
  if (errors.some((problem) => problem.code === 'too-large')) {
    manifestTooLarge(name, maxLength);
  }
  const list: PackageProblem[] = errors.map((problem) => ({
    code: 'manifest_invalid',
    path: problem.identifier ?? name,
    message: `${problem.code}: ${problem.message}`,
  }));
  throw new PackageRefused(list);
}
