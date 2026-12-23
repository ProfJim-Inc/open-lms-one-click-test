import { type XmlElement } from '../../scorm/shared/xml.js';
import { readLaunchMethod, readMasteryScore, readMoveOn } from './attributes.js';
import { collidingNames, readLocation } from './location.js';
import { type CourseReader } from './reader.js';
import { type Cmi5Au, type Cmi5AuLocation, type Cmi5Block, type Cmi5Node } from './types.js';

const AU_CHILDREN = [
  'title',
  'description',
  'objectives',
  'url',
  'launchParameters',
  'entitlementKey',
];
const AU_ATTRIBUTES = ['id', 'moveOn', 'masteryScore', 'launchMethod', 'activityType'];
const BLOCK_CHILDREN = ['title', 'description', 'objectives', 'au', 'block'];

function optionalText(reader: CourseReader, element: XmlElement, name: string): string | null {
  const found = reader.child(element, name);
  return found === undefined ? null : found.text;
}

function readUrl(
  reader: CourseReader,
  element: XmlElement,
  id: string,
): { url: string; location: Cmi5AuLocation } {
  const url = reader.child(element, 'url')?.text ?? '';
  const fallback: Cmi5AuLocation = { kind: 'unsupported', url };
  if (url === '') {
    reader.problems.error('missing-url', 'An AU needs a <url>.', id);
    return { url, location: fallback };
  }
  const read = readLocation(url, reader.packaged);
  if (!read.ok) {
    reader.problems.error(read.code, read.message, id);
    return { url, location: fallback };
  }
  const colliding = read.location.kind === 'unsupported' ? [] : collidingNames(url);
  if (colliding.length > 0) {
    reader.problems.error(
      'launch-parameter-collision',
      `The url uses ${colliding.join(', ')}, which cmi5 adds at launch.`,
      id,
    );
  } else if (read.location.kind === 'external') {
    reader.problems.warning(
      'external-url',
      `The AU is loaded from ${url}, outside the package.`,
      id,
    );
  } else if (read.location.kind === 'unsupported') {
    reader.problems.warning(
      'unsupported-url-scheme',
      `The url "${url}" cannot be launched by this LMS.`,
      id,
    );
  }
  return { url, location: read.location };
}

function readAu(reader: CourseReader, element: XmlElement, blockIds: string[]): Cmi5Au {
  const id = reader.id(element);
  reader.claim(id);
  reader.inspect(element, AU_CHILDREN, AU_ATTRIBUTES, id);
  const { url, location } = readUrl(reader, element, id);
  const activityType = element.attributes.get('activityType')?.trim();
  return {
    kind: 'au',
    id,
    title: reader.texts(element, 'title', id),
    description: reader.texts(element, 'description', id),
    objectiveIds: reader.objectiveIds(element, id),
    url,
    location,
    launchable: location.kind !== 'unsupported',
    moveOn: readMoveOn(element, reader, id),
    masteryScore: readMasteryScore(element, reader, id),
    launchMethod: readLaunchMethod(element, reader, id),
    activityType: activityType === undefined || activityType === '' ? null : activityType,
    launchParameters: optionalText(reader, element, 'launchParameters'),
    // An empty key entitles to nothing, and LMS.LaunchData has no place for one (10.2.7).
    entitlementKey: optionalText(reader, element, 'entitlementKey') || null,
    blockIds,
  };
}

function readBlock(reader: CourseReader, element: XmlElement, blockIds: string[]): Cmi5Block {
  const id = reader.id(element);
  reader.claim(id);
  reader.inspect(element, BLOCK_CHILDREN, ['id'], id);
  const block: Cmi5Block = {
    kind: 'block',
    id,
    title: reader.texts(element, 'title', id),
    description: reader.texts(element, 'description', id),
    objectiveIds: reader.objectiveIds(element, id),
    children: readNodes(reader, element, [...blockIds, id]),
    blockIds,
  };
  if (block.children.length === 0) {
    reader.problems.error(
      'empty-block',
      'A block needs at least one AU or block.',
      id || undefined,
    );
  }
  return block;
}

/** The AUs and blocks directly inside `parent`, in document order. */
export function readNodes(
  reader: CourseReader,
  parent: XmlElement,
  blockIds: string[],
): Cmi5Node[] {
  const nodes: Cmi5Node[] = [];
  for (const element of parent.children) {
    if (element.namespace !== reader.namespace) {
      continue;
    }
    if (element.name === 'au') {
      nodes.push(readAu(reader, element, blockIds));
    } else if (element.name === 'block') {
      nodes.push(readBlock(reader, element, blockIds));
    }
  }
  return nodes;
}

/** Every AU and block at any depth, in document order. */
export function flatten(nodes: readonly Cmi5Node[]): { aus: Cmi5Au[]; blocks: Cmi5Block[] } {
  const aus: Cmi5Au[] = [];
  const blocks: Cmi5Block[] = [];
  const visit = (node: Cmi5Node): void => {
    if (node.kind === 'au') {
      aus.push(node);
    } else {
      blocks.push(node);
      node.children.forEach(visit);
    }
  };
  nodes.forEach(visit);
  return { aus, blocks };
}
