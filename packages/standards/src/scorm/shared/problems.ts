import { type XmlFailureCode } from './xml.js';

// A hostile manifest can produce a problem per element and put a huge identifier in each one.
const MAX_PER_SEVERITY = 100;
const MAX_TEXT_LENGTH = 300;

/** The errors the version-independent part of the reader can report. */
export type PackageErrorCode =
  | XmlFailureCode
  | 'not-a-manifest'
  | 'no-organization'
  | 'missing-identifier'
  | 'duplicate-identifier'
  | 'missing-resource'
  | 'sub-manifest-unsupported'
  | 'unsafe-href'
  | 'no-launchable-item';

/** The warnings the version-independent part of the reader can report. */
export type PackageWarningCode =
  | 'default-organization-missing'
  | 'default-organization-not-found'
  | 'missing-title'
  | 'scormtype-missing'
  | 'scormtype-invalid'
  | 'resource-without-href'
  | 'href-on-web'
  | 'launch-on-web'
  | 'unsafe-file-href'
  | 'missing-dependency'
  | 'invalid-parameters'
  | 'sub-manifest-ignored'
  | 'too-many-problems';

export type ManifestProblemOf<E extends string, W extends string> =
  | { severity: 'error'; code: E; message: string; identifier?: string }
  | { severity: 'warning'; code: W; message: string; identifier?: string };

/** What the shared reader code needs from a problem list, whatever else the list accepts. */
export interface PackageProblems {
  error(code: PackageErrorCode, message: string, identifier?: string): void;
  warning(code: PackageWarningCode, message: string, identifier?: string): void;
}

function shorten(text: string): string {
  return text.length > MAX_TEXT_LENGTH ? `${text.slice(0, MAX_TEXT_LENGTH)}...` : text;
}

function withIdentifier(identifier: string | undefined): { identifier?: string } {
  return identifier === undefined ? {} : { identifier: shorten(identifier) };
}

export class Problems<E extends string, W extends string> {
  private readonly errors: ManifestProblemOf<E, W>[] = [];
  private readonly warnings: ManifestProblemOf<E, W>[] = [];
  private leftOut = 0;

  error(code: E, message: string, identifier?: string): void {
    this.keep(this.errors, {
      severity: 'error',
      code,
      message: shorten(message),
      ...withIdentifier(identifier),
    });
  }

  warning(code: W, message: string, identifier?: string): void {
    this.keep(this.warnings, {
      severity: 'warning',
      code,
      message: shorten(message),
      ...withIdentifier(identifier),
    });
  }

  get hasErrors(): boolean {
    return this.errors.length > 0;
  }

  /** Errors first, then warnings, then a note when some problems were left out. */
  get list(): ManifestProblemOf<E, W | 'too-many-problems'>[] {
    const kept: ManifestProblemOf<E, W | 'too-many-problems'>[] = [
      ...this.errors,
      ...this.warnings,
    ];
    if (this.leftOut > 0) {
      kept.push({
        severity: 'warning',
        code: 'too-many-problems',
        message: `${this.leftOut} more problems were found and left out of this list.`,
      });
    }
    return kept;
  }

  private keep(bucket: ManifestProblemOf<E, W>[], problem: ManifestProblemOf<E, W>): void {
    if (bucket.length < MAX_PER_SEVERITY) {
      bucket.push(problem);
    } else {
      this.leftOut += 1;
    }
  }
}
