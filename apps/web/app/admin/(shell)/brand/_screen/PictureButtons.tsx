'use client';

import { Button } from '@open-lms/maker-ui';
import { useRef, useState, type ChangeEvent, type DragEvent, type JSX } from 'react';

const ACCEPT = 'image/svg+xml,image/png,image/jpeg,image/webp';

interface ChooseProps {
  label: string;
  onFile: (file: File) => Promise<void>;
}

/** Opens the browser's own file window. */
export function ChooseButton({ label, onFile }: ChooseProps): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const chosen = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const file = target.files?.[0];
    // Emptied, so choosing the same file again is still a change.
    target.value = '';
    if (file) {
      setReading(true);
      await onFile(file);
      setReading(false);
    }
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        aria-label={label}
        hidden
        onChange={(event) => void chosen(event)}
      />
      <Button
        variant="secondary"
        size="sm"
        loading={reading}
        onClick={() => input.current?.click()}
      >
        {label}
      </Button>
    </>
  );
}

/** What an area needs to take a file dropped on it. */
export function useDrop(onFile: (file: File) => Promise<void>) {
  const [over, setOver] = useState(false);
  return {
    'data-over': over,
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      const file = event.dataTransfer.files[0];
      if (file) {
        void onFile(file);
      }
    },
  };
}
