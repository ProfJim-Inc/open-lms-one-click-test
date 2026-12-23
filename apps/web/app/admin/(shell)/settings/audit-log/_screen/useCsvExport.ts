'use client';

import { useState } from 'react';
import type { ExportProblem } from '../_copy/screen';
import { exportHref, type AuditState } from '../_state/address';

const TOO_BROAD = 400;
const REFUSED: readonly number[] = [401, 403];
// Some browsers read the file a moment after the click that saves it.
const KEEP_MS = 10_000;

const pad = (n: number): string => String(n).padStart(2, '0');
const fileName = (day: Date): string =>
  `audit-log-${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}.csv`;

function save(file: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = fileName(new Date());
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), KEEP_MS);
}

function problemOf(status: number): ExportProblem {
  if (status === TOO_BROAD) {
    return 'too_broad';
  }
  return REFUSED.includes(status) ? 'refused' : 'failed';
}

async function download(href: string): Promise<ExportProblem | null> {
  try {
    const answer = await fetch(href);
    if (!answer.ok) {
      return problemOf(answer.status);
    }
    save(await answer.blob());
    return null;
  } catch {
    return 'failed';
  }
}

export interface CsvExport {
  busy: boolean;
  problem: ExportProblem | null;
  run: () => void;
}

/** Saves what the filters leave as one file. Fetched, not linked to, so a refusal can be said. */
export function useCsvExport(state: AuditState): CsvExport {
  const [busy, setBusy] = useState(false);
  // Kept with what was asked, so it goes away once the filters are others.
  const [failed, setFailed] = useState<{ href: string; problem: ExportProblem } | null>(null);
  const href = exportHref(state);
  const run = async (): Promise<void> => {
    setBusy(true);
    setFailed(null);
    const problem = await download(href);
    setFailed(problem && { href, problem });
    setBusy(false);
  };
  return { busy, problem: failed?.href === href ? failed.problem : null, run: () => void run() };
}
