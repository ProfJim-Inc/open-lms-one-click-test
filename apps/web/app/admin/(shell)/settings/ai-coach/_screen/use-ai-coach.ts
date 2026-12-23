'use client';

import { CoachUrl, type AiCoachBody, type PictureBody } from '@open-lms/contracts';
import { useState } from 'react';
import type { AiCoachView } from '../../../../../_api/ai-coach';
import type { Message } from '../../../brand/_screen/Outcome';
import { shrink } from '../../../brand/_screen/shrink';
import { changeCoachAction, changeCoachPictureAction } from './actions';
import type { AiCoachResult } from './change';
import { COPY, failureOf } from './copy';

export interface Draft {
  isOn: boolean;
  name: string;
  url: string;
}

const draftOf = ({ isOn, name, url }: AiCoachView): Draft => ({
  isOn,
  name: name ?? '',
  url: url ?? '',
});
const bodyOf = ({ isOn, name, url }: Draft): AiCoachBody => ({
  isOn,
  name: name.trim() || null,
  url: url.trim() || null,
});
const isSame = (one: AiCoachBody, other: AiCoachBody): boolean =>
  one.isOn === other.isOn && one.name === other.name && one.url === other.url;

type Send = () => Promise<AiCoachResult>;

/** Stops at the first part that fails. Saving again then sends only what is not saved yet. */
async function sendAll(parts: readonly Send[], onSaved: (coach: AiCoachView) => void) {
  for (const send of parts) {
    // A call that never left throws; the person needs the same words as for no answer.
    const result = await send().catch((): AiCoachResult => ({ kind: 'unreachable' }));
    if (result.kind !== 'done') {
      return result.kind;
    }
    onSaved(result.coach);
  }
  return null;
}

/** A picture chosen here and not saved. Null: go back to none of our own. */
type Picked = PictureBody | null | undefined;

const shown = (picked: Picked, saved: string | null): string | null =>
  picked === undefined ? saved : picked && `data:${picked.contentType};base64,${picked.data}`;

function partsOf(draft: Draft, picked: Picked, saved: AiCoachView): Send[] {
  const body = bodyOf(draft);
  const settings = isSame(body, bodyOf(draftOf(saved))) ? [] : [() => changeCoachAction(body)];
  return picked === undefined ? settings : [...settings, () => changeCoachPictureAction(picked)];
}

const messageOf = (failure: Parameters<typeof failureOf>[0] | null): Message =>
  failure === null
    ? { tone: 'done', text: COPY.saved }
    : { tone: 'failed', text: failureOf(failure) };

/** Whether something is being saved, and what the person is told about it. */
function useSaving() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const run = async (send: () => ReturnType<typeof sendAll>): Promise<void> => {
    setBusy(true);
    setMessage(null);
    const failure = await send();
    setBusy(false);
    setMessage(messageOf(failure));
  };
  return { busy, message, setMessage, run };
}

/** The coach in use, what was changed here and not saved, and what came of saving. */
export function useAiCoach(current: AiCoachView) {
  const [saved, setSaved] = useState(current);
  const [draft, setDraft] = useState(() => draftOf(current));
  const [picked, setPicked] = useState<Picked>();
  const { busy, message, setMessage, run } = useSaving();
  const url = draft.url.trim();
  const isBadLink = url !== '' && !CoachUrl.safeParse(url).success;
  const parts = partsOf(draft, picked, saved);
  const save = () =>
    run(async () => {
      const failure = await sendAll(parts, setSaved);
      if (failure === null) {
        setPicked(undefined);
      }
      return failure;
    });
  const pick = async (file: File): Promise<void> => {
    const body = await shrink(file, 'coach');
    setMessage(body ? null : { tone: 'failed', text: COPY.unreadable });
    if (body) {
      setPicked(body);
    }
  };
  return {
    draft,
    isBadLink,
    picture: shown(picked, saved.picture),
    canSave: parts.length > 0 && !isBadLink,
    busy,
    message,
    save,
    pick,
    set: (change: Partial<Draft>) => {
      setMessage(null);
      setDraft((now) => ({ ...now, ...change }));
    },
    // With none in use, taking back the one just chosen changes nothing.
    removePicture: () => setPicked(saved.picture === null ? undefined : null),
  };
}

export type AiCoachDraft = ReturnType<typeof useAiCoach>;
