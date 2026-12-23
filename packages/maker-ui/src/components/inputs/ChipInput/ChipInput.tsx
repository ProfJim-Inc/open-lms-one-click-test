import type { ChangeEvent, ClipboardEvent, JSX, KeyboardEvent } from 'react';
import { describedBy, FieldFrame, frameState, useFieldId } from '../../internal';
import { ChipDraft, ChipFrame, ChipItem, ChipList, ChipRemove, ChipText } from './ChipInput.styles';
import type { ChipInputProps } from './ChipInput.types';
import { useChipList } from './useChipList';
import { CloseIcon } from '../../../icons';

const removeText = (chip: string): string => `Remove ${chip}`;

interface ChipsProps {
  chips: readonly string[];
  labelledBy: string;
  /** Disabled or read-only: chips show without remove buttons. */
  locked: boolean;
  removeLabel: (chip: string) => string;
  onRemove: (index: number) => void;
}

function Chips({ chips, labelledBy, locked, removeLabel, onRemove }: ChipsProps): JSX.Element {
  return (
    <ChipList aria-labelledby={labelledBy}>
      {chips.map((chip, index) => (
        <ChipItem key={chip} data-locked={locked || undefined}>
          <ChipText>{chip}</ChipText>
          {locked ? null : (
            <ChipRemove
              type="button"
              aria-label={removeLabel(chip)}
              onClick={() => onRemove(index)}
            >
              <CloseIcon size={14} />
            </ChipRemove>
          )}
        </ChipItem>
      ))}
    </ChipList>
  );
}

type ChipList = ReturnType<typeof useChipList>;

function draftKeyDown(list: ChipList, event: KeyboardEvent<HTMLInputElement>): void {
  if (event.currentTarget.readOnly || event.nativeEvent.isComposing) {
    return;
  }
  if (event.key === 'Enter') {
    event.preventDefault();
    list.add(list.draft);
  } else if (event.key === 'Backspace' && list.draft === '' && list.chips.length > 0) {
    list.remove(list.chips.length - 1);
  }
}

// Text inputs strip newlines on insert, so a multi-line paste is split before it lands.
function draftPaste(list: ChipList, event: ClipboardEvent<HTMLInputElement>): void {
  const text = event.clipboardData.getData('text');
  const { readOnly, selectionStart, selectionEnd } = event.currentTarget;
  if (readOnly || !/[\r\n]/.test(text)) {
    return;
  }
  event.preventDefault();
  const start = selectionStart ?? list.draft.length;
  const end = selectionEnd ?? start;
  list.edit(list.draft.slice(0, start) + text + list.draft.slice(end));
}

function draftHandlers(list: ChipList) {
  return {
    onChange: (event: ChangeEvent<HTMLInputElement>) => list.edit(event.target.value),
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => draftKeyDown(list, event),
    onPaste: (event: ClipboardEvent<HTMLInputElement>) => draftPaste(list, event),
  };
}

/** Maker chip field: Enter or comma adds, inline validation, duplicate guard, labelled remove. */
export function ChipInput({
  label,
  removeLabel = removeText,
  hint,
  error,
  disabled,
  readOnly,
  id,
  className,
  ...state
}: ChipInputProps): JSX.Element {
  const fieldId = useFieldId(id);
  const list = useChipList(state);
  const message = list.problem ?? error;
  return (
    <FieldFrame id={fieldId} label={label} hint={hint} error={message} className={className}>
      <ChipFrame {...frameState({ error: message, disabled, readOnly })}>
        <Chips
          chips={list.chips}
          labelledBy={`${fieldId}-label`}
          locked={Boolean(disabled || readOnly)}
          removeLabel={removeLabel}
          onRemove={list.removeAndFocus}
        />
        <ChipDraft
          ref={list.input}
          id={fieldId}
          value={list.draft}
          placeholder={state.placeholder}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={Boolean(message) || undefined}
          aria-describedby={describedBy(fieldId, { hint, error: message })}
          {...draftHandlers(list)}
        />
      </ChipFrame>
    </FieldFrame>
  );
}
