'use client';

import { useEffect, useRef, useState } from 'react';
import { PACKAGE_COPY as C } from './package-copy';
import { runPackage, type PackageState, type PackageUse } from './run';
import { sendPackage } from './send';

const START: PackageState = { stage: { kind: 'choosing' }, refused: null };

export interface PackageUpload extends PackageState {
  /** For a screen reader: what just happened, when nothing else on the page says it. */
  said: string;
  choose: (file: File) => void;
  cancel: () => void;
  /** From what was added back to choosing. */
  again: () => void;
}

/** One upload at a time. A package goes in one piece, so stopping means starting again. */
export function usePackageUpload(use: PackageUse): PackageUpload {
  const [state, setState] = useState(START);
  const [said, setSaid] = useState('');
  const current = useRef<AbortController | null>(null);
  // Leaving the page ends the sending.
  useEffect(() => () => current.current?.abort(), []);

  const choose = (file: File) => {
    current.current?.abort();
    const mine = new AbortController();
    current.current = mine;
    setSaid('');
    void runPackage({
      ...use,
      file,
      send: sendPackage,
      now: () => Date.now(),
      signal: mine.signal,
      onChange: setState,
    });
  };
  const cancel = () => {
    current.current?.abort();
    setState(START);
    setSaid(C.cancelled);
  };
  const again = () => {
    setState(START);
    setSaid(C.next);
  };
  return { ...state, said, choose, cancel, again };
}
