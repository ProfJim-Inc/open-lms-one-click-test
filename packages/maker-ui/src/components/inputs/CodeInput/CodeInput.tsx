import { useId } from 'react';
import type { JSX, ReactNode } from 'react';
import { describedBy, FieldFrame } from '../../internal';
import { Spinner } from '../../actions/Spinner';
import { BusyChip, BusyLabel, CodeBox, CodeBusy, CodeRow } from './CodeInput.styles';
import type { CodeInputProps } from './CodeInput.types';
import { useCodeBoxes } from './useCodeBoxes';
import type { BoxHandlers } from './useCodeBoxes';

const DIGIT = /^[0-9]$/;
const defaultBoxLabel = (position: number, length: number): string =>
  `Digit ${position} of ${length}`;

interface BoxListProps {
  cells: readonly string[];
  refs: { current: (HTMLInputElement | null)[] };
  handlers: (index: number) => BoxHandlers;
  shared: Record<string, unknown>;
  boxLabel: (position: number, length: number) => string;
  autoFocus?: boolean;
}

function BoxList({ cells, refs, handlers, shared, boxLabel, autoFocus }: BoxListProps): ReactNode {
  return cells.map((cell, index) => (
    <CodeBox
      key={index}
      ref={(node) => {
        refs.current[index] = node;
      }}
      value={cell}
      data-empty={cell === '' || undefined}
      {...handlers(index)}
      {...shared}
      aria-label={boxLabel(index + 1, cells.length)}
      autoComplete={index === 0 ? 'one-time-code' : 'off'}
      autoFocus={autoFocus && index === 0}
    />
  ));
}

interface SharedAttrs {
  inputMode: 'numeric' | 'text';
  locked: boolean;
  busy: boolean;
  error: ReactNode;
  describedBy: string | undefined;
}

/** Locked boxes take the disabled look; busy ones are only unusable and keep the rest look. */
function sharedBoxAttrs({ inputMode, locked, busy, error, describedBy: ids }: SharedAttrs) {
  const invalid = Boolean(error) || undefined;
  return {
    inputMode,
    disabled: locked || busy,
    'aria-invalid': invalid,
    'aria-describedby': ids,
    'data-invalid': invalid,
    'data-disabled': locked || undefined,
    'data-busy': (busy && !locked) || undefined,
  };
}

/** The spinner over the boxes while busy; the label is read, not shown. */
function BusyCover({ label }: { label?: string }): JSX.Element {
  return (
    <CodeBusy data-testid="code-input-busy">
      <BusyChip>
        <Spinner size="md" />
      </BusyChip>
      <BusyLabel role="status">{label}</BusyLabel>
    </CodeBusy>
  );
}

/** The box group's aria: named by the label, disabled while locked or busy. */
const groupAria = (groupId: string, off: boolean, busy: boolean) => ({
  role: 'group',
  'aria-labelledby': `${groupId}-label`,
  'aria-disabled': off || undefined,
  'aria-busy': busy || undefined,
});

/** One-time code entry: N boxes that advance on type, fill on paste and step back on Backspace. */
export function CodeInput({
  label,
  length = 6,
  pattern = DIGIT,
  inputMode = 'numeric',
  error,
  hint,
  locked = false,
  busy = false,
  busyLabel,
  boxLabel = defaultBoxLabel,
  autoFocus,
  id,
  className,
  ...state
}: CodeInputProps): JSX.Element {
  const autoId = useId();
  const groupId = id ?? autoId;
  const boxes = useCodeBoxes({ ...state, length, pattern });
  const ids = describedBy(groupId, { hint, error });
  const off = locked || busy;
  const shared = sharedBoxAttrs({ inputMode, locked, busy, error, describedBy: ids });
  const frame = { id: groupId, label, hint, error, className };
  return (
    <FieldFrame {...frame} labelAs="span">
      <CodeRow length={length} {...groupAria(groupId, off, busy)}>
        <BoxList {...boxes} shared={shared} boxLabel={boxLabel} autoFocus={autoFocus} />
        {busy ? <BusyCover label={busyLabel} /> : null}
      </CodeRow>
    </FieldFrame>
  );
}
