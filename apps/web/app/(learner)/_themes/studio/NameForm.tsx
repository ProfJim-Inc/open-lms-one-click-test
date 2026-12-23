import {
  useEffect,
  useId,
  useRef,
  type JSX,
  type MouseEvent,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import { VisuallyHidden } from '../../../admin/_ui/parts';
import { NAME_COPY } from './own-name-copy';
import styles from './person.module.css';
import ui from './ui.module.css';
import type { OwnName } from './use-own-name';

/** Goes to the end of the text, first and after each problem, so typing goes on from there. */
function useCursorAtEnd(refusals: number) {
  const input = useRef<HTMLInputElement>(null);
  const isNew = useRef(true);
  useEffect(() => {
    const field = input.current;
    if (field !== null && (isNew.current || refusals > 0)) {
      field.setSelectionRange(field.value.length, field.value.length);
      field.focus();
    }
    isNew.current = false;
  }, [refusals]);
  return input;
}

/** The second press of a double click on the name lands here, and would select a word. */
function useNoDoubleClickFromName(): (event: MouseEvent) => void {
  const startedOnName = useRef(true);
  return (event) => {
    startedOnName.current &&= event.detail > 1;
    if (startedOnName.current) {
      event.preventDefault();
    }
  };
}

function NameField({ name, text, problem, refusals, saving, type }: OwnName): JSX.Element {
  const id = useId();
  const input = useCursorAtEnd(refusals);
  const onMouseDown = useNoDoubleClickFromName();
  const wrong = problem === null ? {} : { 'aria-invalid': true, 'aria-describedby': id };
  return (
    <>
      <div className={styles.swap}>
        {/* Keeps the room the name took, so nothing below it moves. */}
        <span className={styles.line} aria-hidden="true">
          <span className={styles.name}>{name}</span>
        </span>
        <label className={styles.field}>
          <VisuallyHidden>{NAME_COPY.label}</VisuallyHidden>
          <input
            ref={input}
            type="text"
            autoComplete="name"
            placeholder={NAME_COPY.label}
            value={text}
            readOnly={saving}
            {...wrong}
            onMouseDown={onMouseDown}
            onChange={({ target }) => type(target.value)}
          />
        </label>
      </div>
      {problem === null ? null : (
        <p key={refusals} id={id} className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </>
  );
}

/** The name's own line as a field, what stays below it, and one row to finish with. */
export function NameForm({ own, children }: { own: OwnName; children: ReactNode }): JSX.Element {
  const { saving, save, cancel } = own;
  const onSubmit = (event: SubmitEvent): void => {
    event.preventDefault();
    void save();
  };
  return (
    <form className={styles.who} noValidate onSubmit={onSubmit}>
      <NameField {...own} />
      {children}
      <div className={styles.actions}>
        <button type="button" className={ui.button} aria-disabled={saving} onClick={cancel}>
          {NAME_COPY.cancel}
        </button>
        <button type="submit" className={ui.button} data-solid aria-disabled={saving}>
          {saving ? NAME_COPY.saving : NAME_COPY.save}
        </button>
      </div>
    </form>
  );
}
