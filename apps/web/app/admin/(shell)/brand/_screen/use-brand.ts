'use client';

import type { BrandLook, PictureBody } from '@open-lms/contracts';
import { useState } from 'react';
import type { BrandView, PictureKind } from '../../../../_api/brand';
import { sameLook, STANDARD_LOOK } from '../../../../_brand/palette';
import { changeLookAction, changePictureAction } from './actions';
import type { BrandResult } from './change';
import { COPY, failureOf } from './copy';
import type { Message } from './Outcome';
import { shrink } from './shrink';

/** A picture chosen here and not published. Null: go back to having none. */
type Picked = Partial<Record<PictureKind, PictureBody | null>>;

export interface BrandDraft {
  look: BrandLook;
  /** What the page shows: the picture just chosen, else the one in use. */
  pictures: Record<PictureKind, string | null>;
  changed: boolean;
  busy: boolean;
  message: Message;
  setLook: (change: Partial<BrandLook>) => void;
  pick: (kind: PictureKind, file: File) => Promise<void>;
  remove: (kind: PictureKind) => void;
  publish: () => Promise<void>;
}

const KINDS: readonly PictureKind[] = ['logo', 'background'];

const addressOf = (picked: PictureBody | null): string | null =>
  picked && `data:${picked.contentType};base64,${picked.data}`;

function shown(kind: PictureKind, picked: Picked, saved: BrandView): string | null {
  const own = picked[kind];
  return own === undefined ? saved[kind] : addressOf(own);
}

interface Part {
  /** The picture it is about, or the colors. */
  of: PictureKind | 'look';
  send: () => Promise<BrandResult>;
}

/** Only what changed is sent, one part at a time. */
function partsOf(look: BrandLook, picked: Picked, saved: BrandView): Part[] {
  const pictures = KINDS.flatMap((kind): Part[] => {
    const body = picked[kind];
    return body === undefined ? [] : [{ of: kind, send: () => changePictureAction(kind, body) }];
  });
  const same = sameLook(look, saved.look ?? STANDARD_LOOK);
  return same ? pictures : [{ of: 'look', send: () => changeLookAction(look) }, ...pictures];
}

type OnSaved = (part: Part['of'], brand: BrandView) => void;

/** Stops at the first part that fails. Publishing again then sends only what is not saved yet. */
async function sendAll(parts: readonly Part[], onSaved: OnSaved): Promise<BrandResult | null> {
  let last: BrandResult | null = null;
  for (const { of, send } of parts) {
    // A call that never left throws; the person needs the same words as for no answer.
    last = await send().catch((): BrandResult => ({ kind: 'unreachable' }));
    if (last.kind !== 'done') {
      return last;
    }
    onSaved(of, last.brand);
  }
  return last;
}

/** Sends the changes and tells what came of it. */
function usePublish(parts: readonly Part[], onSaved: OnSaved) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const publish = async () => {
    setBusy(true);
    setMessage(null);
    const result = await sendAll(parts, onSaved);
    setBusy(false);
    if (result?.kind === 'done') {
      setMessage({ tone: 'done', text: COPY.published });
    } else if (result) {
      setMessage({ tone: 'failed', text: failureOf(result.kind) });
    }
  };
  return { busy, message, setMessage, publish };
}

/** The brand in use, what was changed here and not published, and what came of publishing. */
export function useBrand(current: BrandView): BrandDraft {
  const [saved, setSaved] = useState(current);
  const [look, setLook] = useState(current.look ?? STANDARD_LOOK);
  const [picked, setPicked] = useState<Picked>({});
  const put = (kind: PictureKind, body: PictureBody | null | undefined) =>
    setPicked((now) => ({ ...now, [kind]: body }));
  const parts = partsOf(look, picked, saved);
  const { setMessage, ...sending } = usePublish(parts, (part, brand) => {
    setSaved(brand);
    if (part !== 'look') {
      put(part, undefined);
    }
  });
  const pick = async (kind: PictureKind, file: File) => {
    const body = await shrink(file, kind);
    setMessage(body ? null : { tone: 'failed', text: COPY.unreadable });
    if (body) {
      put(kind, body);
    }
  };
  return {
    ...sending,
    look,
    pictures: {
      logo: shown('logo', picked, saved),
      background: shown('background', picked, saved),
    },
    changed: parts.length > 0,
    setLook: (change) => {
      setMessage(null);
      setLook((now) => ({ ...now, ...change }));
    },
    pick,
    // With none in use, taking back the one just chosen changes nothing.
    remove: (kind) => put(kind, saved[kind] === null ? undefined : null),
  };
}
