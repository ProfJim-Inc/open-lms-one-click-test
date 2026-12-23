import { parseXml, type XmlElement } from '../../scorm/shared/xml.js';
import { CMI5_NAMESPACE } from '../vocabulary.js';
import { flatten, readNodes } from './nodes.js';
import { CourseReader } from './reader.js';
import {
  type Cmi5Course,
  type Cmi5CourseResult,
  type Cmi5Objective,
  type ReadCmi5CourseOptions,
} from './types.js';

const DEFAULT_MAX_LENGTH = 5_000_000;
const DEFAULT_MAX_DEPTH = 64;
const ROOT_CHILDREN = ['course', 'objectives', 'au', 'block'];
const TEXT_CHILDREN = ['title', 'description'];

function readObjectives(reader: CourseReader, root: XmlElement): Cmi5Objective[] {
  const container = reader.child(root, 'objectives');
  if (container === undefined) {
    return [];
  }
  reader.inspect(container, ['objective'], []);
  return reader.children(container, 'objective').map((element) => {
    const id = reader.id(element);
    reader.claim(id);
    reader.inspect(element, TEXT_CHILDREN, ['id'], id);
    return {
      id,
      title: reader.texts(element, 'title', id),
      description: reader.texts(element, 'description', id),
    };
  });
}

function readCourse(reader: CourseReader, root: XmlElement): Cmi5Course {
  const element = reader.child(root, 'course');
  if (element === undefined) {
    reader.problems.error('missing-course', 'A course structure needs a <course> element.');
  }
  const id = element === undefined ? '' : reader.id(element);
  if (element !== undefined) {
    reader.inspect(element, TEXT_CHILDREN, ['id'], id);
  }
  const objectives = readObjectives(reader, root);
  const children = readNodes(reader, root, []);
  return {
    id,
    title: element === undefined ? [] : reader.texts(element, 'title', id),
    description: element === undefined ? [] : reader.texts(element, 'description', id),
    objectives,
    children,
    ...flatten(children),
  };
}

function checkWhole(reader: CourseReader, course: Cmi5Course): void {
  if (course.id !== '' && reader.ids.has(course.id)) {
    reader.problems.warning(
      'course-id-reused',
      `The course id "${course.id}" is also the id of a block, AU or objective.`,
      course.id,
    );
  }
  const declared = new Set(course.objectives.map((objective) => objective.id));
  for (const reference of new Set(reader.objectiveReferences)) {
    if (!declared.has(reference)) {
      reader.problems.warning(
        'unknown-objective',
        `The objective "${reference}" is referred to but not declared.`,
        reference,
      );
    }
  }
  if (course.aus.length === 0) {
    reader.problems.error('no-au', 'A course structure needs at least one AU.');
  } else if (!reader.problems.hasErrors && !course.aus.some((au) => au.launchable)) {
    // A refused url already explains why its AU cannot be launched.
    reader.problems.error(
      'no-launchable-au',
      'No AU in the course structure can be launched by this LMS.',
    );
  }
}

/** The namespace to read the document in, or undefined after refusing it. */
function rootNamespace(
  reader: Pick<CourseReader, 'problems'>,
  root: XmlElement,
): string | undefined {
  if (root.name !== 'courseStructure') {
    reader.problems.error(
      'not-a-course-structure',
      `The root element is "${root.name}", and a cmi5 course structure starts with "courseStructure".`,
    );
    return undefined;
  }
  if (root.namespace === '') {
    reader.problems.warning(
      'namespace-missing',
      `The root element has no namespace; it was read as ${CMI5_NAMESPACE}.`,
    );
    return '';
  }
  if (root.namespace !== CMI5_NAMESPACE) {
    reader.problems.error(
      'wrong-namespace',
      `The root element is in the namespace "${root.namespace}", not the cmi5 one.`,
    );
    return undefined;
  }
  return CMI5_NAMESPACE;
}

/**
 * Reads the text of a cmi5 `cmi5.xml` course structure (cmi5 13, 14), with the hostile-input limits
 * of the SCORM manifest readers: no DTD, no entity beyond the predefined ones, bounded length and
 * depth, and AU urls that must stay inside the package. Unzipping the package is the caller's work.
 */
export function readCmi5CourseStructure(
  xml: string,
  options: ReadCmi5CourseOptions = {},
): Cmi5CourseResult {
  const probe = new CourseReader(CMI5_NAMESPACE, true);
  const parsed = parseXml(xml, {
    maxLength: options.maxLength ?? DEFAULT_MAX_LENGTH,
    maxDepth: options.maxDepth ?? DEFAULT_MAX_DEPTH,
  });
  if (!parsed.ok) {
    probe.problems.error(parsed.code, parsed.message);
    return { ok: false, problems: probe.problems.list };
  }
  const namespace = rootNamespace(probe, parsed.root);
  if (namespace === undefined) {
    return { ok: false, problems: probe.problems.list };
  }
  const reader = new CourseReader(namespace, options.packaged ?? true);
  if (namespace === '') {
    rootNamespace(reader, parsed.root);
  }
  reader.inspect(parsed.root, ROOT_CHILDREN, []);
  const course = readCourse(reader, parsed.root);
  checkWhole(reader, course);
  return reader.problems.hasErrors
    ? { ok: false, problems: reader.problems.list }
    : { ok: true, course, warnings: reader.problems.list };
}
