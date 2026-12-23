import type { Course, ShownContent, ShownKind } from '../../../../_api/course-shape';
import { isPackageKind } from '../../../../_api/package-kind';
import { kindLabel } from '../_copy/courses';
import { completionOf, readableTime } from '../_course/facts';

export interface CurriculumItem {
  key: string;
  kind: ShownKind;
  /** What it is called: its title, or where it has none its file or its address without the scheme. */
  name: string;
  description?: string;
  /** Its length when it has one, and when it is done. */
  about: string;
  /** Set when it can be opened from here. */
  href?: string;
}

export interface CurriculumModule {
  key: string;
  /** Null for the one part of a course that is not divided. */
  title: string | null;
  items: readonly CurriculumItem[];
}

const WEB = /^https?:\/\//i;

function lengthOf(content: ShownContent): string {
  if (content.kind !== 'video') {
    return '';
  }
  const { durationSeconds } = content;
  return durationSeconds === null ? 'Length not given yet. ' : `${readableTime(durationSeconds)}. `;
}

// The API tells no more of a package than its type, and there are no words for a newer type.
const ON_REPORT = 'Done when the content reports that the learner has finished';
const UNKNOWN = 'Something this page has no details for';

// A tool's address only works when the LMS opens it for a learner, so it is not a link here.
const canFollow = (kind: ShownKind, url: string): boolean => kind !== 'lti' && WEB.test(url);

/** What a course's own name already says is left to its file, its address or its type. */
function nameOf(content: ShownContent): string {
  if (content.kind === 'video' && content.file) {
    return content.file.fileName;
  }
  return 'url' in content && content.url !== null
    ? content.url.replace(WEB, '').replace(/\/$/, '')
    : kindLabel(content.kind);
}

function factsOf(content: ShownContent): Pick<CurriculumItem, 'kind' | 'about' | 'href'> {
  const { kind } = content;
  if (!('url' in content)) {
    return { kind, about: isPackageKind(kind) ? ON_REPORT : UNKNOWN };
  }
  const about = lengthOf(content) + completionOf(content);
  // An uploaded video has a file instead of an address, and is not opened from here.
  return {
    kind,
    about,
    ...(content.url !== null && canFollow(kind, content.url) ? { href: content.url } : {}),
  };
}

/** What a course that was never divided is made of: the one thing it opens. */
export function curriculumOf({ content }: Pick<Course, 'content'>): CurriculumModule[] {
  if (content === null) {
    return [];
  }
  const item = { key: 'content', name: nameOf(content), ...factsOf(content) };
  return [{ key: 'course', title: null, items: [item] }];
}

interface Module {
  /** Its id, or what stands for it until it is saved. */
  key: string;
  title: string;
  items: readonly {
    key: string;
    title: string;
    description: string | null;
    content: ShownContent;
  }[];
}

/** What a course of modules is made of, saved or still being made. */
export const curriculumOfModules = (modules: readonly Module[]): CurriculumModule[] =>
  modules.map(({ key, title, items }) => ({
    key,
    title,
    items: items.map(({ key: itemKey, title: name, description, content }) => ({
      key: itemKey,
      name,
      ...(description ? { description } : {}),
      ...factsOf(content),
    })),
  }));
