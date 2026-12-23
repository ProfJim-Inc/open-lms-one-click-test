'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import type { Changes } from '../../sign-in/_screen/useChanges';
import { addToolAction, changeToolAction } from '../_actions/actions';
import type { AddResult, ChangeResult } from '../_actions/tools';
import { reasonText } from '../_copy/reasons';
import { SAID } from '../_copy/screen';
import { checkTool, TOOL_FIELDS, valuesOf, type ToolField, type ToolValues } from '../_state/form';
import type { OutsideTool } from '../_state/tool';

interface FormState {
  wrong: readonly ToolField[];
  /** A problem that is not about one field. */
  problem: string | null;
}
const CLEAN: FormState = { wrong: [], problem: null };

export interface ToolForm extends FormState {
  values: ToolValues;
  set: (change: Partial<ToolValues>) => void;
  idOf: (field: ToolField) => string;
  submit: (event: FormEvent) => void;
  /** The tool that was just added: from then on the dialog is about our addresses. */
  added: OutsideTool | null;
}

export interface ToolFormOptions {
  /** The tool to change; null to add one. */
  tool: OutsideTool | null;
  changes: Changes;
  onChanged: () => void;
}

function useFocusOnWrong(wrong: readonly ToolField[], base: string): void {
  useEffect(() => {
    const first = TOOL_FIELDS.find((field) => wrong.includes(field));
    if (first !== undefined) {
      document.getElementById(`${base}-${first}`)?.focus();
    }
  }, [wrong, base]);
}

/** The form that adds a tool, or changes one. */
export function useToolForm({ tool, changes, onChanged }: ToolFormOptions): ToolForm {
  const base = useId();
  const [values, setValues] = useState(() => valuesOf(tool));
  const [state, setState] = useState<FormState>(CLEAN);
  const [added, setAdded] = useState<OutsideTool | null>(null);
  useFocusOnWrong(state.wrong, base);
  const send = async (body: unknown): Promise<void> => {
    const result = await changes.run<AddResult | ChangeResult>(() =>
      tool ? changeToolAction(tool.id, body) : addToolAction(body),
    );
    if (result?.kind === 'added') {
      setAdded(result.tool);
    } else if (result?.kind === 'changed') {
      changes.say({ tone: 'done', text: SAID.changed });
      onChanged();
    } else if (result?.kind === 'invalid') {
      setState({ wrong: result.fields, problem: null });
    } else if (result?.kind === 'refused') {
      setState({ wrong: [], problem: reasonText(result.reason, result.requestId) });
    }
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const checked = checkTool(values, tool);
    setState(checked.ok ? CLEAN : { wrong: checked.fields, problem: null });
    if (checked.ok) {
      void send(checked.body);
    }
  };
  const set = (change: Partial<ToolValues>) => setValues((now) => ({ ...now, ...change }));
  return { values, set, idOf: (field) => `${base}-${field}`, ...state, submit, added };
}
