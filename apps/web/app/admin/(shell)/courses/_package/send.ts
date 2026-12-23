import { Cmi5Package, ScormPackage } from '@open-lms/contracts';
import { z } from 'zod';
import { CourseModules } from '../../../../_api/course-shape';
import type { PackageKind } from '../../../../_api/package-kind';
import { putFile, type PutEnd } from '../_upload/put-file';

const Added = z.union([ScormPackage, Cmi5Package]);
export type AddedPackage = z.infer<typeof Added>;
/** What an upload to a place in a course answers. */
const AddedThere = z.object({ package: Added, itemId: z.string(), course: CourseModules });

/** The item that plays the package, and what the course is made of now, others' changes included. */
export type StoredItem = Pick<z.infer<typeof AddedThere>, 'itemId' | 'course'>;

/** A module takes a package as a new item. An item takes it in place of the one it has. */
export interface PackagePlace {
  kind: 'module' | 'item';
  id: string;
}

export interface PackageTarget {
  courseId: string;
  /** Left out for a course that is one part. */
  place?: PackagePlace;
}

const Refusal = z.object({
  error: z.object({ code: z.string(), paths: z.array(z.string()).optional() }),
});

export type SendEnd =
  | { ok: true; added: AddedPackage; stored?: StoredItem }
  /** One of the API's codes, or `unreachable`, `unexpected`, `over_limit` or `file_unreadable`. */
  | { ok: false; code: string; problems: string[] };

export interface PackageToSend extends PackageTarget {
  kind: PackageKind;
  file: File;
}

export type SendPackage = (
  what: PackageToSend,
  onSent: (bytes: number) => void,
  signal: AbortSignal,
) => Promise<SendEnd>;

type Answered = Extract<PutEnd, { kind: 'answered' }>;

const no = (code: string, problems: string[] = []): SendEnd => ({ ok: false, code, problems });

const TOO_LARGE = 413;

function goodEnd(json: unknown, isPlaced: boolean): SendEnd {
  if (isPlaced) {
    const there = AddedThere.safeParse(json);
    return there.success
      ? { ok: true, added: there.data.package, stored: there.data }
      : no('unexpected');
  }
  const added = Added.safeParse(json);
  return added.success ? { ok: true, added: added.data } : no('unexpected');
}

function endOf({ good, status, json }: Answered, isPlaced: boolean): SendEnd {
  if (good) {
    return goodEnd(json, isPlaced);
  }
  const refusal = Refusal.safeParse(json);
  if (refusal.success) {
    return no(refusal.data.error.code, refusal.data.error.paths);
  }
  // A proxy in front of the LMS has a limit of its own, and answers with a page of its own.
  return no(status === TOO_LARGE ? 'over_limit' : 'unexpected');
}

const FOLDER = { module: 'modules', item: 'items' } as const;

function addressOf({ courseId, place, kind }: PackageToSend): string {
  const within = place ? `/${FOLDER[place.kind]}/${encodeURIComponent(place.id)}` : '';
  return `/admin-api/courses/${encodeURIComponent(courseId)}${within}/package/${kind}`;
}

/** Sends the zip in one go. The answer comes once the LMS has unpacked and checked it. */
export const sendPackage: SendPackage = async (what, onSent, signal) => {
  const { file } = what;
  const url = addressOf(what);
  const end = await putFile({ url, type: 'application/zip', bytes: file }, onSent, signal);
  if (end.kind === 'answered') {
    return endOf(end, what.place !== undefined);
  }
  return no(end.kind === 'lost' ? 'unreachable' : 'file_unreadable');
};
