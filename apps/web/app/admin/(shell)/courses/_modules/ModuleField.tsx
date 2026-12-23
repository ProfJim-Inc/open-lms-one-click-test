'use client';

import { SearchSelect, Select } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { isModuleFull } from './changes';
import type { Draft } from './draft';
import { EDITOR_COPY as C, LIMIT_COPY } from './editor-copy';

/** From so many modules on, typing a few letters is quicker than reading the list. */
const SHORT_LIST = 12;

/** Whether an item that moves on has so many modules to go to that they are searched. */
export const isSearched = (draft: Draft): boolean => draft.length - 1 > SHORT_LIST;

export interface ModuleFieldProps {
  draft: Draft;
  value: string | null;
  onChange: (moduleKey: string) => void;
  /** The module that is no answer: the one the item is in. */
  without?: string;
}

/** Which module. One that is full is shown and cannot be chosen. */
export function ModuleField({ draft, value, onChange, without }: ModuleFieldProps): JSX.Element {
  const options = draft.flatMap((module, index) =>
    module.key === without
      ? []
      : [
          {
            value: module.key,
            label: C.moduleLabel(index + 1, module.title),
            disabled: isModuleFull(module),
            description: isModuleFull(module) ? LIMIT_COPY.module : undefined,
          },
        ],
  );
  const Field = options.length > SHORT_LIST ? SearchSelect : Select;
  return <Field label={C.into} options={options} value={value} onChange={onChange} />;
}
