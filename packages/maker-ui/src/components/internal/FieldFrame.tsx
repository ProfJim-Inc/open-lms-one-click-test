import { styled } from '@mui/material/styles';
import type { JSX, ReactNode } from 'react';
import { ErrorIcon } from '../../icons';

export interface FieldFrameProps {
  /** Base id; hint and error ids derive from it. */
  id: string;
  label?: ReactNode;
  /** `label` points at the control; `span` labels a group via `aria-labelledby`. */
  labelAs?: 'label' | 'span';
  hint?: ReactNode;
  error?: ReactNode;
  counter?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Ids a control lists in `aria-describedby`. */
export function describedBy(
  id: string,
  parts: { hint?: ReactNode; error?: ReactNode },
): string | undefined {
  const ids = [parts.error ? `${id}-error` : null, parts.hint ? `${id}-hint` : null].filter(
    Boolean,
  );
  return ids.length > 0 ? ids.join(' ') : undefined;
}

const Root = styled('div')({ display: 'grid', gap: 6, minWidth: 0 });

const Label = styled('label')(({ theme }) => ({
  ...theme.typography.fieldLabel,
  color: theme.maker.input.color.label,
}));

const Foot = styled('div')({ display: 'flex', gap: 12, alignItems: 'flex-start', minWidth: 0 });

const Hint = styled('p')(({ theme }) => ({
  ...theme.typography.fieldHelper,
  margin: 0,
  color: theme.maker.input.color.helper,
  flex: 1,
  minWidth: 0,
}));

const ErrorText = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  display: 'flex',
  gap: 6,
  alignItems: 'flex-start',
  color: theme.maker.input.color.messageError,
  '& svg': { flex: 'none', marginTop: 1 },
}));

const Counter = styled('span')(({ theme }) => ({
  ...theme.typography.fieldHelper,
  marginLeft: 'auto',
  color: theme.maker.input.color.helper,
  fontVariantNumeric: 'tabular-nums',
}));

/** Field error line with the Maker error icon. */
export function FieldError({ id, children }: { id: string; children: ReactNode }): JSX.Element {
  return (
    <ErrorText id={id}>
      <ErrorIcon />
      <span>{children}</span>
    </ErrorText>
  );
}

/** Label, control, then hint / error / counter, wired by id. */
export function FieldFrame(props: FieldFrameProps): JSX.Element {
  const { id, label, labelAs = 'label', hint, error, counter, className, children } = props;
  const labelProps = labelAs === 'label' ? { htmlFor: id } : { as: 'span' as const };
  const hasFoot = Boolean(hint) || Boolean(counter);
  return (
    <Root className={className}>
      {label ? (
        <Label id={`${id}-label`} {...labelProps}>
          {label}
        </Label>
      ) : null}
      {children}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
      {hasFoot ? (
        <Foot>
          {hint ? <Hint id={`${id}-hint`}>{hint}</Hint> : null}
          {counter ? <Counter aria-live="polite">{counter}</Counter> : null}
        </Foot>
      ) : null}
    </Root>
  );
}
