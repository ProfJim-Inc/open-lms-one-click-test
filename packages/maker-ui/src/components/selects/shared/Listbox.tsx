import { useEffect, useRef } from 'react';
import type { JSX, RefObject } from 'react';
import {
  ListRoot,
  OptionCheck,
  OptionDescription,
  OptionImage,
  OptionRow,
  OptionText,
} from './Listbox.styles';
import type { SelectOption } from './option.types';
import { revealInList } from './revealInList';
import { CheckIcon } from '../../../icons';

export interface ListboxProps {
  id: string;
  /** Accessible name of the list. */
  label: string;
  options: readonly SelectOption[];
  value: string | null;
  active: number;
  onChoose: (index: number) => void;
  onActivate: (index: number) => void;
}

/** Option element id for `aria-activedescendant`. */
export function optionId(listId: string, index: number): string {
  return `${listId}-option-${index}`;
}

function useScrollActive(list: RefObject<HTMLUListElement | null>, listId: string, active: number) {
  useEffect(() => {
    const option = active >= 0 ? document.getElementById(optionId(listId, active)) : null;
    if (list.current && option) {
      revealInList(list.current, option);
    }
  }, [list, listId, active]);
}

/** Maker listbox; focus stays on the trigger or search field, which point here with activedescendant. */
export function Listbox(props: ListboxProps): JSX.Element {
  const { id, label, options, value, active, onChoose, onActivate } = props;
  const list = useRef<HTMLUListElement>(null);
  useScrollActive(list, id, active);
  return (
    <ListRoot ref={list} role="listbox" id={id} aria-label={label}>
      {options.map((option, index) => (
        <OptionRow
          key={option.value}
          role="option"
          id={optionId(id, index)}
          aria-selected={option.value === value}
          aria-disabled={option.disabled || undefined}
          data-active={index === active}
          onMouseDown={(event) => event.preventDefault()}
          onMouseMove={() => (option.disabled || index === active ? undefined : onActivate(index))}
          onClick={() => (option.disabled ? undefined : onChoose(index))}
        >
          {option.image ? (
            <OptionImage aria-hidden="true">
              <img src={option.image} alt="" loading="lazy" />
            </OptionImage>
          ) : null}
          <OptionText>
            <span>{option.label}</span>
            {option.description ? (
              <OptionDescription>{option.description}</OptionDescription>
            ) : null}
          </OptionText>
          <OptionCheck aria-hidden="true">
            <CheckIcon size={16} strokeWidth={2.2} />
          </OptionCheck>
        </OptionRow>
      ))}
    </ListRoot>
  );
}
