import type { JSX, ReactNode } from 'react';
import { Button } from '../../actions/Button';
import { FileMeta, FileName, FileRow, FileSize, FileThumb } from './FileDrop.styles';
import { formatBytes } from './fileRules';
import { FileIcon } from '../../../icons';

export interface SelectedFileRowProps {
  file: File;
  /** Thumbnail for the slot; the file icon shows without it. */
  preview?: (file: File) => ReactNode;
  disabled: boolean;
  onRemove: () => void;
}

/** The chosen file: thumbnail slot, name, size and a Remove action. */
export function SelectedFileRow({
  file,
  preview,
  disabled,
  onRemove,
}: SelectedFileRowProps): JSX.Element {
  return (
    <FileRow data-selected-file="">
      <FileThumb aria-hidden={preview ? undefined : true}>
        {preview ? preview(file) : <FileIcon size={20} />}
      </FileThumb>
      <FileMeta>
        <FileName>{file.name}</FileName>
        <FileSize>{formatBytes(file.size)}</FileSize>
      </FileMeta>
      <Button
        variant="tertiary"
        size="sm"
        aria-label={`Remove ${file.name}`}
        disabled={disabled}
        onClick={onRemove}
      >
        Remove
      </Button>
    </FileRow>
  );
}
