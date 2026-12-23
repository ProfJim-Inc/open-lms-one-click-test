import type { JSX } from 'react';
import { describedBy } from '../../internal';
import { Listbox, optionId } from '../shared/Listbox';
import { isLocked } from '../shared/isLocked';
import { openIndex, reconcileActive } from '../shared/listModel';
import { listName, SelectFrame, triggerLabelledBy } from '../shared/SelectFrame';
import { SelectPopover } from '../shared/SelectPopover';
import { SelectTrigger } from '../shared/SelectTrigger';
import { useSelectCore } from '../shared/useSelectCore';
import type { SelectCore } from '../shared/useSelectCore';
import { selectListWidth } from './Select.styles';
import type { SelectProps } from './Select.types';
import { useSelectKeys } from './useSelectKeys';

function useChoose(props: SelectProps, core: SelectCore): (index: number) => void {
  return (index) => {
    const option = props.options[index];
    if (isLocked(props) || !option || option.disabled) {
      return;
    }
    if (option.value !== core.selected) {
      core.setSelected(option.value);
      props.onChange?.(option.value, option);
    }
    core.hide(true);
  };
}

function triggerAria(props: SelectProps, core: SelectCore) {
  const { ids, open, active } = core;
  return {
    role: 'combobox',
    'aria-haspopup': 'listbox' as const,
    'aria-controls': open ? ids.list : undefined,
    'aria-activedescendant': open && active >= 0 ? optionId(ids.list, active) : undefined,
    'aria-labelledby': triggerLabelledBy(ids, Boolean(props.label), false),
    'aria-label': props.label ? undefined : props['aria-label'],
    'aria-describedby': describedBy(ids.trigger, props),
    'aria-invalid': props.error ? true : undefined,
    'aria-readonly': props.readOnly || undefined,
  };
}

interface SelectListProps {
  props: SelectProps;
  core: SelectCore;
  choose: (index: number) => void;
}

function SelectList({ props, core, choose }: SelectListProps): JSX.Element {
  return (
    <SelectPopover
      open={core.open}
      anchor={core.trigger}
      width={selectListWidth(core.anchorWidth)}
      space={core.space}
      onDismiss={() => core.hide(false)}
    >
      <Listbox
        id={core.ids.list}
        label={listName(props)}
        options={props.options}
        value={core.selected}
        active={core.active}
        onChoose={choose}
        onActivate={core.setActive}
      />
    </SelectPopover>
  );
}

// The highlight as rendered: only while open, and never past the current options.
function liveCore(options: SelectProps['options'], core: SelectCore): SelectCore {
  const active = core.open ? reconcileActive(options, core.active, core.selected) : -1;
  return { ...core, active };
}

/** Maker select for short lists: a field-styled combobox over a custom listbox, never a native popup. */
export function Select(props: SelectProps): JSX.Element {
  const { options, placeholder = 'Choose', size = 'md', disabled, readOnly } = props;
  const core = liveCore(options, useSelectCore(props));
  const choose = useChoose(props, core);
  const onKeyDown = useSelectKeys(core, options, choose);
  const current = options.find((o) => o.value === core.selected);
  const toggle = (): void =>
    core.open ? core.hide(true) : core.show(openIndex(options, core.selected));
  return (
    <SelectFrame {...props} id={core.ids.trigger} value={core.selected}>
      <SelectTrigger
        {...triggerAria(props, core)}
        ref={core.trigger}
        id={core.ids.trigger}
        size={size}
        open={core.open}
        display={current?.label ?? null}
        placeholder={placeholder}
        error={props.error}
        disabled={disabled}
        readOnly={readOnly}
        active={props.active}
        {...(readOnly ? {} : { onClick: toggle, onKeyDown })}
      />
      <SelectList props={props} core={core} choose={choose} />
    </SelectFrame>
  );
}
