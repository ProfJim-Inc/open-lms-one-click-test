'use client';

import { useRef } from 'react';
import type { CourseModules } from '../../../../_api/course-shape';
import type { PackageUse } from '../_package/run';
import { usePackageUpload } from '../_package/usePackageUpload';
import type { Draft, DraftItem, DraftModule } from './draft';

/** Whether a file can go in now. A module or an item has to be stored before one can. */
export type Ready =
  /** `saved`: what is stored now. Null when nothing had to be saved. */
  | { ok: true; courseId: string; saved: CourseModules | null }
  /** `tell` puts the reason on the page, once the dialog over it is gone. */
  | { ok: false; tell: () => void };

/** What the page around the modules does for an upload. */
export interface PackageHost {
  /** What happens before the file is sent, said before it is chosen. */
  note: string | null;
  ready: () => Promise<Ready>;
  /** Shows what is stored now. Nothing was changed here since it was saved. */
  take: (stored: CourseModules) => void;
  read: (courseId: string) => Promise<CourseModules | null>;
}

interface Place {
  kind: 'module' | 'item';
  idIn: (saved: CourseModules | null) => string | null;
}

interface Options {
  host: PackageHost;
  has: PackageUse['has'];
  place: Place;
  /** The place has an id of its own from here on. */
  onPlaced?: (id: string) => void;
  onAdded: (itemId: string, stored: CourseModules) => void;
  onClose: () => void;
}

/** Uploads a package into a place of the course, after saving what was changed. */
export function usePackageItem({ host, has, place, onPlaced, onAdded, onClose }: Options) {
  const course = useRef('');
  return usePackageUpload({
    has,
    into: place.kind,
    target: async () => {
      const ready = await host.ready();
      if (!ready.ok) {
        onClose();
        ready.tell();
        return null;
      }
      const { courseId, saved } = ready;
      const id = place.idIn(saved) ?? '';
      course.current = courseId;
      if (saved) {
        host.take(saved);
        onPlaced?.(id);
      }
      return { courseId, place: { kind: place.kind, id } };
    },
    onStored: ({ itemId, course: stored }) => {
      host.take(stored);
      onAdded(itemId, stored);
    },
    onLost: async (signal) => {
      const stored = await host.read(course.current);
      if (stored && !signal.aborted) {
        host.take(stored);
      }
    },
  });
}

/** A module has the same place in the list before and after a save. */
export const inModule = (draft: Draft, module: DraftModule): Place => {
  const at = draft.findIndex(({ key }) => key === module.key);
  return { kind: 'module', idIn: (saved) => (saved ? saved.modules[at]?.id : module.id) ?? null };
};

export const atItem = ({ id }: DraftItem): Place => ({ kind: 'item', idIn: () => id });
