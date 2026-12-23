import { styled } from '@mui/material/styles';
import type { JSX } from 'react';
import { CheckIcon, CopyIcon } from '../../../icons';
import { visuallyHidden } from '../../internal';
import { Button } from '../Button';
import type { CopyButtonProps } from './CopyButton.types';
import { useCopy } from './useCopy';

const Spoken = styled('span')(visuallyHidden);

/** Copies text to the clipboard and confirms it in place ("Copied", announced politely); `data-copied` marks that state. */
export function CopyButton({
  text,
  label,
  copiedLabel = 'Copied',
  copiedFor,
  onCopied,
  onError,
  variant = 'secondary',
  ...button
}: CopyButtonProps): JSX.Element {
  const { copied, copy } = useCopy({ onCopied, onError, copiedFor });
  const read = typeof text === 'function' ? text : () => text;
  return (
    <>
      <Button
        {...button}
        variant={variant}
        data-copied={copied ? '' : undefined}
        startIcon={copied ? <CheckIcon /> : <CopyIcon />}
        onClick={() => void copy(read())}
      >
        {copied ? copiedLabel : label}
      </Button>
      <Spoken role="status">{copied ? copiedLabel : ''}</Spoken>
    </>
  );
}
