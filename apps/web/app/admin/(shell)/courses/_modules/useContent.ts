'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { CourseModules } from '../../../../_api/course-shape';
import { readModulesAction, saveModulesAction } from '../_actions/actions';
import type { Failure } from '../_actions/outcome';
import { coursePath } from '../_course/model';
import type { Change } from './changes';
import { EDITOR_COPY as E } from './editor-copy';
import { editOf, isChanged, isStored, reconcile, withChange, type Edit } from './edit';
import { forgetEdit, keepEdit, readKeptEdit } from './kept-edit';
import type { Clashes } from './merge';
import { readStored } from './read-stored';
import { saveEdit, type SaveEnd } from './save-edit';
import { useIsLeft } from './useIsLeft';
import type { PackageHost } from './usePackageItem';

export type ContentProblem =
  { kind: 'merged'; clashes: Clashes } | { kind: 'refused'; failure: Failure };

export interface ContentOptions {
  courseId: string;
  /** Whose changes these are, so nobody else gets them back in the same tab. */
  owner: string;
  modules: CourseModules;
  /** Learners see what is saved right away. */
  isLive: boolean;
}

const isDirty = (edit: Edit): boolean => isChanged(edit) || edit.sent.length > 0;

/** Writes the changes to this tab as they are made, until they are saved or given up. */
function useKeeping({ courseId, owner }: ContentOptions, edit: Edit) {
  const isReady = useRef(false);
  const isOver = useRef(false);
  useEffect(() => {
    if (!isReady.current) {
      // What was kept is only on its way in.
      isReady.current = true;
      return;
    }
    if (isOver.current) {
      return;
    }
    if (isDirty(edit)) {
      keepEdit(owner, courseId, edit);
    } else {
      forgetEdit();
    }
  }, [owner, courseId, edit]);
  return () => {
    isOver.current = true;
    forgetEdit();
  };
}

/** The changes, put back after a reload took the page away. */
function useKeptEdit(options: ContentOptions) {
  const { courseId, owner, modules } = options;
  const [edit, setEdit] = useState(() => editOf(modules));
  const [problem, setProblem] = useState<ContentProblem | null>(null);
  const [isRestored, setRestored] = useState(false);
  // After the first draw, as the server cannot know what the tab kept.
  useEffect(() => {
    const kept = readKeptEdit(owner, courseId);
    if (kept) {
      const now = reconcile(kept, modules);
      setEdit(now.edit);
      setProblem(now.isMerged ? { kind: 'merged', clashes: now.clashes } : null);
      setRestored(!now.isMerged && isDirty(now.edit));
    }
  }, []);
  const forget = useKeeping(options, edit);

  /** At once: a reload can come before React runs an effect. */
  const mark = (next: Edit) => {
    keepEdit(owner, courseId, next);
    setEdit(next);
  };
  /** Goes on from what is stored. */
  const take = (stored: CourseModules) => {
    setEdit(editOf(stored));
    setProblem(null);
    setRestored(false);
  };
  const apply = (change: Change) => {
    setEdit((now) => withChange(now, change));
    setRestored(false);
    // What was refused is no longer what is here.
    setProblem((now) => (now?.kind === 'merged' ? now : null));
  };
  const undo = () => take(modules);
  return { edit, mark, apply, forget, take, undo, problem, setProblem, isRestored };
}
type Kept = ReturnType<typeof useKeptEdit>;

const NOTHING = () => undefined;
type Saved = { ok: true; modules: CourseModules } | { ok: false; tell: () => void };

/** Saves the modules, one save at a time. */
function useSaving(courseId: string, kept: Kept) {
  const { edit, mark, forget, setProblem } = kept;
  const [isSaving, setSaving] = useState(false);
  const sending = useRef(false);
  const isLeft = useIsLeft();
  /** While it is being saved, the changes stay in this tab: the answer may be no. */
  const leave = () => {
    isLeft.current = true;
    if (!sending.current) {
      forget();
    }
  };
  const over = () => {
    sending.current = false;
    setSaving(false);
  };
  const refusedBy = (end: Exclude<SaveEnd, { kind: 'saved' }>): Saved => {
    sending.current = false;
    if (isLeft.current && end.kind === 'merged') {
      // Nobody is here to be told. What is kept finds their changes again the next time.
      return { ok: false, tell: NOTHING };
    }
    over();
    mark(end.edit);
    const { kind } = end;
    const problem = kind === 'merged' ? end : { kind, failure: end.failure };
    return { ok: false, tell: () => setProblem(problem) };
  };
  /** Busy until `over`, as what comes next belongs to it. */
  const save = async (): Promise<Saved> => {
    if (sending.current) {
      return { ok: false, tell: NOTHING };
    }
    sending.current = true;
    setSaving(true);
    setProblem(null);
    const run = { courseId, edit, onSend: mark, read: readModulesAction, save: saveModulesAction };
    const end = await saveEdit(run);
    return end.kind === 'saved' ? { ok: true, modules: end.modules } : refusedBy(end);
  };
  return { isSaving, isLeft, save, over, leave };
}

/** Lets a package go in: the place for it is saved first. */
function usePackages(options: ContentOptions, kept: Kept, saving: ReturnType<typeof useSaving>) {
  const { courseId, modules, isLive } = options;
  const router = useRouter();
  // A course that was never divided has no module to upload to before it is saved with one.
  const [isDivided, setDivided] = useState(modules.modules.every(({ title }) => title !== null));
  const isReady = isDivided && isStored(kept.edit);
  const packages: PackageHost = {
    note: isReady ? null : E[isLive ? 'packageSavesLive' : 'packageSaves'],
    ready: async () => {
      if (isReady) {
        return { ok: true, courseId, saved: null };
      }
      const end = await saving.save();
      return end.ok ? { ok: true, courseId, saved: end.modules } : end;
    },
    take: (stored) => {
      saving.over();
      setDivided(true);
      kept.take(stored);
      // Pages kept for Back were made before this.
      router.refresh();
    },
    read: readStored,
  };
  return packages;
}

export type ContentState = ReturnType<typeof useContent>;

/** The modules of a saved course: changing them, saving them, and uploading into them. */
export function useContent(options: ContentOptions) {
  const { courseId } = options;
  const router = useRouter();
  const kept = useKeptEdit(options);
  const saving = useSaving(courseId, kept);
  const packages = usePackages(options, kept, saving);
  const { edit } = kept;
  const saveThen = async (path: string) => {
    const end = await saving.save();
    if (!end.ok) {
      end.tell();
      return;
    }
    kept.forget();
    // Busy until the next page is there. Whoever left while it was being saved stays away.
    if (!saving.isLeft.current) {
      router.push(path);
    }
  };
  return {
    ...kept,
    isSaving: saving.isSaving,
    leave: saving.leave,
    isDirty: isDirty(edit),
    /** Whether a save got no answer, so it may have been done. */
    isUncertain: edit.sent.length > 0,
    /** Goes to a page of this course, with what is not saved yet saved first. */
    go: (path: string) => (isStored(edit) ? router.push(path) : saveThen(path)),
    save: () => saveThen(`${coursePath(courseId)}?changed=1`),
    packages,
  };
}
