export type XapiProblemCode =
  | 'not-an-object'
  | 'missing-property'
  | 'null-value'
  | 'wrong-type'
  | 'unknown-property'
  | 'wrong-case'
  | 'invalid-format'
  | 'invalid-value'
  | 'not-allowed'
  | 'duplicate'
  | 'too-many-problems';

export interface XapiProblem {
  /** Where the problem is, such as `context.contextActivities.parent[0].id`. Empty for the whole. */
  path: string;
  code: XapiProblemCode;
  /** The requirement broken, such as `xAPI Data 2.4.2.1`. */
  clause: string;
  message: string;
}

export type XapiVersion = '1.0.3' | '2.0.0';

// A hostile statement can produce a problem per key and put a huge key in each path.
const MAX_PROBLEMS = 100;
const MAX_TEXT_LENGTH = 300;

function shorten(text: string): string {
  return text.length > MAX_TEXT_LENGTH ? `${text.slice(0, MAX_TEXT_LENGTH)}...` : text;
}

/** The first MAX_PROBLEMS problems found, and only a count of the rest. */
export class ProblemList {
  private readonly kept: XapiProblem[] = [];
  private leftOut = 0;

  get isEmpty(): boolean {
    return this.kept.length === 0;
  }

  add(problem: XapiProblem): void {
    if (this.kept.length < MAX_PROBLEMS) {
      this.kept.push(problem);
    } else {
      this.leftOut += 1;
    }
  }

  /** Adds the problems of `other`, each moved by `place`, and counts the ones it left out. */
  addAll(other: ProblemList, place: (path: string) => string): void {
    const room = MAX_PROBLEMS - this.kept.length;
    for (const problem of other.kept.slice(0, room)) {
      this.kept.push({ ...problem, path: place(problem.path) });
    }
    this.leftOut += Math.max(0, other.kept.length - room) + other.leftOut;
  }

  toArray(): XapiProblem[] {
    if (this.leftOut === 0) {
      return [...this.kept];
    }
    return [
      ...this.kept,
      {
        path: '',
        code: 'too-many-problems',
        clause: '',
        message: `${this.leftOut} more problems were found and left out of this list.`,
      },
    ];
  }
}

/** Which rules apply and where problems go, passed down while a statement is walked. */
export class Check {
  readonly found = new ProblemList();

  constructor(readonly version: XapiVersion) {}

  report(path: string, code: XapiProblemCode, clause: string, message: string): void {
    this.found.add({ path: shorten(path), code, clause, message: shorten(message) });
  }
}

/** The clause of xAPI 1.0.3 Part Two (Data). */
export function data(section: string): string {
  return `xAPI Data ${section}`;
}

/** The clause of xAPI 1.0.3 Part Three (Communication). */
export function communication(section: string): string {
  return `xAPI Communication ${section}`;
}

/** The clause of IEEE 9274.1.1 (xAPI 2.0), for rules 1.0.3 does not have. */
export function ieee(section: string): string {
  return `IEEE 9274.1.1 ${section}`;
}
