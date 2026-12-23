import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import type { JSX, ReactNode } from 'react';
import { quick } from './styles';

/** Row for a switch, checkbox or radio: control, then label and description. */
export const ChoiceRoot = styled('label')(({ theme }) => ({
  display: 'inline-grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  columnGap: theme.maker.space.sm,
  alignItems: 'start',
  cursor: 'pointer',
  minWidth: 0,
  '&[data-disabled="true"]': { cursor: 'default', color: theme.maker.text.disabled },
  '&[data-row="true"]': choiceRow(theme),
}));

/** A choice that fills its list row, so the whole row picks it. */
function choiceRow(theme: Theme): CSSObject {
  const { space, surface } = theme.maker;
  const picked = '&:has(input:checked:not(:disabled))';
  return {
    display: 'grid',
    flex: '1 1 auto',
    alignSelf: 'stretch',
    alignContent: 'center',
    boxSizing: 'border-box',
    width: '100%',
    padding: `${space.xs}px ${space.sm}px`,
    transition: quick(theme, ['background-color']),
    '&:not([data-disabled="true"]):hover': { background: surface.tertiaryHover },
    [picked]: { background: surface.selectedSubtle },
    [`${picked}:hover`]: {
      background: `linear-gradient(${surface.tertiaryHover}, ${surface.tertiaryHover}), ${surface.selectedSubtle}`,
    },
  };
}

const ChoiceText = styled('span')({ display: 'grid', gap: 2, minWidth: 0 });

const ChoiceTitle = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  fontWeight: theme.typography.label.fontWeight,
  color: 'inherit',
  // A long unbreakable label (an email) wraps instead of widening its container.
  overflowWrap: 'anywhere',
}));

const ChoiceDescription = styled('span')(({ theme }) => ({
  ...theme.typography.fieldHelper,
  color: theme.maker.input.color.helper,
  overflowWrap: 'anywhere',
}));

export interface ChoiceTextProps {
  label?: ReactNode;
  description?: ReactNode;
  /** Base id: the title is `${id}-label`, the description `${id}-desc`. */
  id: string;
}

/** aria-labelledby / aria-describedby for a choice control. */
export function choiceAria(id: string, parts: { label?: ReactNode; description?: ReactNode }) {
  return {
    'aria-labelledby': parts.label ? `${id}-label` : undefined,
    'aria-describedby': parts.description ? `${id}-desc` : undefined,
  };
}

/** Label and description beside a choice control; renders nothing when both are empty. */
export function ChoiceLabel({ label, description, id }: ChoiceTextProps): JSX.Element | null {
  if (!label && !description) {
    return null;
  }
  return (
    <ChoiceText>
      {label ? <ChoiceTitle id={`${id}-label`}>{label}</ChoiceTitle> : null}
      {description ? <ChoiceDescription id={`${id}-desc`}>{description}</ChoiceDescription> : null}
    </ChoiceText>
  );
}
