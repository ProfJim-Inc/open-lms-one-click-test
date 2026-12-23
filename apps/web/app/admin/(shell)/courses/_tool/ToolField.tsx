'use client';

import { SearchSelect, Select } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { ToolChoice } from './load';
import { TOOL_COPY as C } from './tool-copy';

export const TOOL_FIELD_ID = 'course-tool';
const SHORT_LIST = 12;

export interface ToolFieldProps {
  tools: readonly ToolChoice[];
  value: string | null;
  isMissing: boolean;
  disabled: boolean;
  onChange: (toolId: string) => void;
}

/** Which tool the course opens. A long list can be searched. */
export function ToolField({ tools, isMissing, ...field }: ToolFieldProps): JSX.Element {
  const shared = {
    ...field,
    id: TOOL_FIELD_ID,
    label: C.tool,
    hint: C.toolHint,
    placeholder: C.chooseTool,
    error: isMissing ? C.toolNeeded : undefined,
    options: tools.map(({ id, name }) => ({ value: id, label: name })),
  };
  return tools.length > SHORT_LIST ? (
    <SearchSelect {...shared} searchLabel={C.searchTools} />
  ) : (
    <Select {...shared} />
  );
}
