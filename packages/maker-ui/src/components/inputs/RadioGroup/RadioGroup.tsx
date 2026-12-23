import { useId, useRef } from 'react';
import type { JSX, KeyboardEvent, RefObject } from 'react';
import {
  ChoiceLabel,
  choiceAria,
  describedBy,
  FieldFrame,
  useControllableState,
} from '../../internal';
import { RadioDot, RadioItem, RadioList } from './RadioGroup.styles';
import type { RadioGroupProps, RadioOption } from './RadioGroup.types';
import { arrowStep, nextEnabled, tabStop } from './radioModel';

type Refs = RefObject<(HTMLButtonElement | null)[]>;

function useRadioKeys(props: RadioGroupProps, select: (value: string) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (index: number, event: KeyboardEvent<HTMLButtonElement>): void => {
    const step = arrowStep(event.key);
    if (step === null || props.disabled) {
      return;
    }
    event.preventDefault();
    const target = nextEnabled(props.options, index, step);
    refs.current[target]?.focus();
    select(props.options[target]?.value ?? '');
  };
  return { refs, onKeyDown };
}

interface ItemProps {
  option: RadioOption;
  index: number;
  id: string;
  checked: boolean;
  tabbable: boolean;
  off: boolean;
  refs: Refs;
  select: (value: string) => void;
  onKeyDown: (index: number, event: KeyboardEvent<HTMLButtonElement>) => void;
}

function RadioOptionItem({ option, index, id, checked, tabbable, off, refs, ...on }: ItemProps) {
  return (
    <RadioItem
      ref={(node) => {
        refs.current[index] = node;
      }}
      type="button"
      role="radio"
      aria-checked={checked}
      aria-disabled={off || undefined}
      tabIndex={tabbable ? 0 : -1}
      {...choiceAria(id, option)}
      onClick={() => (off ? undefined : on.select(option.value))}
      onKeyDown={(event) => on.onKeyDown(index, event)}
    >
      <RadioDot aria-hidden="true" />
      <ChoiceLabel id={id} label={option.label} description={option.description} />
    </RadioItem>
  );
}

/** Maker radio group with roving focus: Tab enters once, arrows move and select. */
export function RadioGroup(props: RadioGroupProps): JSX.Element {
  const { label, options, disabled = false, orientation = 'vertical', hint, error } = props;
  const autoId = useId();
  const baseId = props.id ?? autoId;
  const [selected, select] = useControllableState({
    value: props.value,
    defaultValue: props.defaultValue ?? '',
    onChange: props.onChange,
  });
  const keys = useRadioKeys(props, select);
  const stop = disabled ? -1 : tabStop(options, selected);
  const frame = { id: baseId, label, hint, error, className: props.className };
  return (
    <FieldFrame {...frame} labelAs="span">
      <RadioList
        role="radiogroup"
        aria-labelledby={label ? `${baseId}-label` : undefined}
        aria-label={props['aria-label']}
        aria-describedby={describedBy(baseId, { hint, error })}
        aria-orientation={orientation}
        aria-disabled={disabled || undefined}
      >
        {options.map((option, index) => (
          <RadioOptionItem
            key={option.value}
            option={option}
            index={index}
            id={`${baseId}-${index}`}
            checked={option.value === selected}
            tabbable={index === stop}
            off={disabled || Boolean(option.disabled)}
            refs={keys.refs}
            select={select}
            onKeyDown={keys.onKeyDown}
          />
        ))}
      </RadioList>
    </FieldFrame>
  );
}
