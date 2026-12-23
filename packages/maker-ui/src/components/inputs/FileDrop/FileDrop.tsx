import { useId } from 'react';
import type { JSX, MouseEvent, ReactNode } from 'react';
import { describedBy, FieldFrame } from '../../internal';
import { Button } from '../../actions/Button';
import { DropGroup, DropIcon, DropZone } from './FileDrop.styles';
import type { FileDropProps } from './FileDrop.types';
import { SelectedFileRow } from './SelectedFileRow';
import { useFileDrop } from './useFileDrop';
import { UploadIcon } from '../../../icons';

const stop = (action: () => void) => (event: MouseEvent) => {
  event.stopPropagation();
  action();
};

type Drop = ReturnType<typeof useFileDrop>;

interface ZoneProps {
  drop: Drop;
  invalid: boolean;
  disabled: boolean;
  dropText: ReactNode;
  buttonLabel: string;
  describedById?: string;
}

function Zone({ drop, invalid, disabled, dropText, buttonLabel, describedById }: ZoneProps) {
  return (
    <DropZone
      data-drop-zone=""
      data-over={drop.over || undefined}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
      onClick={drop.open}
      {...drop.zone}
    >
      <DropIcon>
        <UploadIcon size={20} />
      </DropIcon>
      <span>{dropText}</span>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        aria-describedby={describedById}
        onClick={stop(drop.open)}
      >
        {buttonLabel}
      </Button>
    </DropZone>
  );
}

function Picker({ drop, accept }: { drop: Drop; accept?: string }): JSX.Element {
  return (
    <input
      ref={drop.picker}
      type="file"
      accept={accept}
      hidden
      tabIndex={-1}
      onChange={(event) => {
        drop.take(event.target.files);
        event.target.value = '';
      }}
    />
  );
}

/** Drop zone with an Upload button; validates type and size inline. The native input stays hidden. */
export function FileDrop(props: FileDropProps): JSX.Element {
  const { label, hint, error, accept, preview, disabled = false, className } = props;
  const { dropText = 'Drag a file here', buttonLabel = 'Upload' } = props;
  const autoId = useId();
  const baseId = props.id ?? autoId;
  const drop = useFileDrop(props);
  const message = drop.problem ?? error;
  const frame = { id: baseId, label, hint, error: message, className };
  const zone = { drop, disabled, dropText, buttonLabel, invalid: Boolean(message) };
  return (
    <FieldFrame {...frame} labelAs="span">
      <DropGroup role="group" aria-labelledby={`${baseId}-label`}>
        <Zone {...zone} describedById={describedBy(baseId, { hint, error: message })} />
        <Picker drop={drop} accept={accept} />
        {drop.file ? (
          <SelectedFileRow
            file={drop.file}
            preview={preview}
            disabled={disabled}
            onRemove={drop.clear}
          />
        ) : null}
      </DropGroup>
    </FieldFrame>
  );
}
