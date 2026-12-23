import type { ShownKind } from '../../../../_api/course-shape';
import { createPace } from '../_upload/pace';
import type { Sent } from '../_upload/amounts';
import { lookAt } from './look';
import { lookText, refusalTexts } from './refusals';
import type { AddedPackage, PackageTarget, PackageToSend, SendPackage, StoredItem } from './send';

export type Stage =
  | { kind: 'choosing' }
  | { kind: 'looking'; fileName: string }
  /** What was typed is saved first, so that there is a place to send it to. */
  | { kind: 'saving'; fileName: string }
  | { kind: 'sending'; fileName: string; sent: Sent; secondsLeft: number | null }
  | { kind: 'checking'; fileName: string }
  | { kind: 'done'; added: AddedPackage };

export interface PackageState {
  stage: Stage;
  /** The file that was not added and why, until another is chosen. */
  refused: { fileName: string; reasons: string[] } | null;
}

export interface PackageUse {
  /** What the upload replaces. */
  has: ShownKind | 'nothing';
  into: 'course' | 'module' | 'item';
  /** Where it goes, once the file is known to be a package. Null: there is no such place now. */
  target: () => Promise<PackageTarget | null>;
  /** Hears what a course is made of with the package in it. */
  onStored?: (stored: StoredItem) => void;
  /** No answer came, so the package may be there: looks, before anything is said about it. */
  onLost?: (signal: AbortSignal) => Promise<void>;
}

export interface PackageRun extends PackageUse {
  file: File;
  send: SendPackage;
  now: () => number;
  signal: AbortSignal;
  /** Hears every change, and nothing more once the run is stopped. */
  onChange: (state: PackageState) => void;
}

type Show = (state: PackageState) => void;
const at = (stage: Stage): PackageState => ({ stage, refused: null });

/** Turns bytes sent into what the page shows. */
function follow({ file, now }: PackageRun, show: Show) {
  const pace = createPace();
  let allSent = false;
  const onSent = (sentBytes: number): void => {
    allSent = sentBytes >= file.size;
    const sent = { sentBytes, totalBytes: file.size };
    const secondsLeft = pace.secondsLeft(now(), sentBytes, file.size);
    show(
      at(
        allSent
          ? { kind: 'checking', fileName: file.name }
          : { kind: 'sending', fileName: file.name, sent, secondsLeft },
      ),
    );
  };
  return { onSent, allSent: () => allSent };
}

const isLost = (code: string): boolean => code === 'unreachable' || code === 'unexpected';

/** Sends the file to its place. Null: it is there now. */
async function sendTo(run: PackageRun, what: PackageToSend, show: Show): Promise<string[] | null> {
  const { has, into, send, signal } = run;
  const progress = follow(run, show);
  progress.onSent(0);
  const end = await send(what, progress.onSent, signal);
  if (end.ok) {
    if (end.stored && !signal.aborted) {
      run.onStored?.(end.stored);
    }
    show(at({ kind: 'done', added: end.added }));
    return null;
  }
  const allSent = progress.allSent();
  if (allSent && isLost(end.code)) {
    await run.onLost?.(signal);
  }
  const changesType = has !== 'nothing' && has !== what.kind;
  return refusalTexts({ ...end, changesType, allSent, into });
}

/** Looks inside the file, sends it to the address of its kind, and says what came of it. */
export async function runPackage(run: PackageRun): Promise<void> {
  const { into, file, signal } = run;
  const show: Show = (state) => {
    if (!signal.aborted) {
      run.onChange(state);
    }
  };
  const refuse = (reasons: string[]) =>
    show({ stage: { kind: 'choosing' }, refused: { fileName: file.name, reasons } });

  show(at({ kind: 'looking', fileName: file.name }));
  const look = await lookAt(file);
  if (!look.ok) {
    refuse([lookText(look.problem)]);
    return;
  }
  if (into !== 'course') {
    show(at({ kind: 'saving', fileName: file.name }));
  }
  const target = signal.aborted ? null : await run.target();
  if (!target || signal.aborted) {
    return;
  }
  const reasons = await sendTo(run, { ...target, kind: look.kind, file }, show);
  if (reasons) {
    refuse(reasons);
  }
}
