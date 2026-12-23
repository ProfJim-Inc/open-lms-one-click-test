'use client';

import type { ImportCheckResponse, ImportResponse } from '@open-lms/contracts';
import { useEffect, useRef, useState } from 'react';
import * as C from '../_copy/import';
import { findOut, type Found } from './find-out';
import { refusal, sendCheck, sendImport, type Refused } from './send';

/** The file as it was when it was chosen, so what is imported is what was checked. */
interface Chosen {
  name: string;
  bytes: Blob;
}

export type ImportStage =
  | { kind: 'choosing' }
  | { kind: 'checking'; file: string }
  | { kind: 'checked'; file: string; check: ImportCheckResponse }
  | { kind: 'importing'; file: string; check: ImportCheckResponse }
  /** No answer came, so it is asked whether the import was saved. */
  | { kind: 'finding' }
  | { kind: 'done'; check: ImportCheckResponse; result: ImportResponse; found?: boolean };

export interface ImportProblem {
  title: string;
  text: string;
  /** The file is still held, so it can be tried again without choosing it. */
  again: boolean;
}

const START: ImportStage = { kind: 'choosing' };
// Another try with the same file cannot end differently for these.
const FOR_GOOD = new Set(['validation_failed', 'payload_too_large', 'file_unreadable']);
// The import may have gone through all the same: only its answer is missing.
const NO_ANSWER = new Set(['unreachable', 'unexpected']);

async function hold(file: File): Promise<Chosen | null> {
  try {
    return { name: file.name, bytes: new Blob([await file.arrayBuffer()]) };
  } catch {
    return null;
  }
}

export interface ImportRun {
  stage: ImportStage;
  problem: ImportProblem | null;
  choose: (file: File) => void;
  /** Checks the file that is held once more. */
  checkAgain: () => void;
  importAll: () => void;
  startOver: () => void;
}

/** What the page shows: how far the file is, or why it went no further. */
function useShown() {
  const [stage, setStage] = useState<ImportStage>(START);
  const [problem, setProblem] = useState<ImportProblem | null>(null);
  const show = (next: ImportStage): void => {
    setProblem(null);
    setStage(next);
  };
  const stopWith = (reason: ImportProblem): void => {
    setStage(START);
    setProblem(reason);
  };
  const refuse = (file: string, refused: Refused): void =>
    stopWith({
      title: C.refusedFile(file),
      text: C.refusalText(refused),
      again: !FOR_GOOD.has(refused.code),
    });
  return { stage, problem, show, stopWith, refuse };
}
type Shown = ReturnType<typeof useShown>;

/** Asks what an import of the file would do, and shows it. */
async function checkFile(chosen: Chosen, signal: AbortSignal, shown: Shown): Promise<void> {
  if (chosen.bytes.size === 0) {
    shown.refuse(chosen.name, refusal('validation_failed', ['file.empty']));
    return;
  }
  const end = await sendCheck(chosen.bytes, signal);
  if (signal.aborted) {
    return;
  }
  if (end.ok) {
    shown.show({ kind: 'checked', file: chosen.name, check: end.answer });
  } else {
    shown.refuse(chosen.name, end);
  }
}

/** Checking the file that is held. A newer check, or leaving the page, ends an older one. */
function useCheck(shown: Shown) {
  const held = useRef<Chosen | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const begin = (file: string): AbortSignal => {
    running.current?.abort();
    running.current = new AbortController();
    shown.show({ kind: 'checking', file });
    return running.current.signal;
  };
  const choose = async (file: File): Promise<void> => {
    const signal = begin(file.name);
    const chosen = await hold(file);
    if (signal.aborted) {
      return;
    }
    held.current = chosen;
    if (chosen === null) {
      shown.refuse(file.name, refusal('file_unreadable'));
      return;
    }
    await checkFile(chosen, signal, shown);
  };
  const again = (): void => {
    if (held.current) {
      void checkFile(held.current, begin(held.current.name), shown);
    }
  };
  const drop = (): void => {
    running.current?.abort();
    held.current = null;
  };
  return { held, choose, again, drop };
}

/** What the page says once it is known, or not, whether an import without an answer was saved. */
function showFound(shown: Shown, check: ImportCheckResponse, found: Found): void {
  if (found.kind === 'saved') {
    const { new: added, existing, refused: skipped } = check.counts;
    shown.show({ kind: 'done', check, result: { added, existing, skipped }, found: true });
  } else if (found.kind === 'not_saved') {
    shown.stopWith({ title: C.NOT_SAVED_TITLE, text: C.NOT_SAVED, again: true });
  } else {
    const text = NO_ANSWER.has(found.why.code) ? C.UNSURE : C.refusalText(found.why);
    shown.stopWith({ title: C.UNSURE_TITLE, text, again: true });
  }
}

/** Imports the file that was checked, and finds out how it ended when no answer comes. */
async function importFile(
  { name, bytes }: Chosen,
  check: ImportCheckResponse,
  { shown, signal }: { shown: Shown; signal: AbortSignal },
): Promise<void> {
  shown.show({ kind: 'importing', file: name, check });
  // Never stopped by leaving: the API adds everyone in one go, whether or not the page hears it.
  const end = await sendImport(bytes, new AbortController().signal);
  if (end.ok) {
    shown.show({ kind: 'done', check, result: end.answer });
    return;
  }
  if (!NO_ANSWER.has(end.code)) {
    shown.refuse(name, end);
    return;
  }
  if (signal.aborted) {
    return;
  }
  shown.show({ kind: 'finding' });
  const found = await findOut(bytes, signal);
  if (!signal.aborted) {
    showFound(shown, check, found);
  }
}

/** One file from choosing it to its result. One request runs at a time. */
export function useImport(): ImportRun {
  const shown = useShown();
  const { stage, problem, show } = shown;
  const { held, choose, again, drop } = useCheck(shown);
  // Stops a second click that lands before the page shows the first one.
  const busy = useRef(false);
  const finding = useRef<AbortController | null>(null);
  useEffect(() => () => finding.current?.abort(), []);

  const importAll = async (): Promise<void> => {
    const chosen = held.current;
    if (stage.kind !== 'checked' || chosen === null || busy.current) {
      return;
    }
    busy.current = true;
    finding.current = new AbortController();
    await importFile(chosen, stage.check, { shown, signal: finding.current.signal });
    busy.current = false;
  };
  const startOver = (): void => {
    drop();
    show(START);
  };
  return {
    stage,
    problem,
    choose: (file) => void choose(file),
    checkAgain: again,
    importAll: () => void importAll(),
    startOver,
  };
}
