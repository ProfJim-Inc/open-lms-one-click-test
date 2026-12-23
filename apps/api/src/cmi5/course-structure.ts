import { cmi5 } from '@open-lms/standards';
import { type Launchable, type PackageManifest } from '../scorm/package/import.js';
import { type PackageLimits } from '../scorm/package/limits.js';
import { fileOfHref, refuseManifest } from '../scorm/package/manifest-text.js';
import { refuse } from '../scorm/package/problems.js';

const COURSE_STRUCTURE = 'cmi5.xml';

/** A cmi5 package's course structure. `launchFile` is null for an AU on a web site of its own. */
export interface Cmi5Contents extends Launchable {
  title: string;
  course: cmi5.Cmi5Course;
  warnings: string[];
}

/** The one AU this server launches. */
export function onlyAu({ aus }: cmi5.Cmi5Course): cmi5.Cmi5Au {
  if (aus.length > 1) {
    refuse('multi_au_unsupported', 'The course has more than one AU; only one is supported');
  }
  return aus[0];
}

const fileOf = ({ location }: cmi5.Cmi5Au): string | null =>
  location.kind === 'package' ? fileOfHref(location.href) : null;

const textOf = (title: readonly cmi5.Cmi5LangString[]): string | undefined =>
  title.find(({ text }) => text !== '')?.text;

function readCourseStructure(
  xml: string,
  { maxManifestLength: maxLength }: PackageLimits,
): Cmi5Contents {
  const result = cmi5.readCmi5CourseStructure(xml, { maxLength });
  if (!result.ok) {
    const errors = result.problems.filter((problem) => problem.severity === 'error');
    return refuseManifest(errors, COURSE_STRUCTURE, maxLength);
  }
  const { course, warnings } = result;
  const au = onlyAu(course);
  return {
    title: textOf(course.title) ?? textOf(au.title) ?? course.id,
    course,
    launchFile: fileOf(au),
    warnings: [...new Set(warnings.map((warning) => warning.code))],
  };
}

export const CMI5_MANIFEST: PackageManifest<Cmi5Contents> = {
  name: COURSE_STRUCTURE,
  read: readCourseStructure,
};
