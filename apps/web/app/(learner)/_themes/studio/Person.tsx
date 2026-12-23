import { PencilIcon, PersonIcon } from '@open-lms/maker-ui';
import type { JSX, RefObject } from 'react';
import { useAccount } from './account-context';
import { NameForm } from './NameForm';
import { NAME_COPY } from './own-name-copy';
import styles from './person.module.css';
import type { OwnName } from './use-own-name';

interface PersonProps {
  own: OwnName;
  nameButton: RefObject<HTMLButtonElement | null>;
}

/** The name as it reads: with its pencil one button, or plain text for who cannot change it. */
function Name({ own, nameButton }: PersonProps): JSX.Element {
  const text = <span className={styles.name}>{own.name}</span>;
  if (!useAccount()?.canChangeName) {
    return <p className={styles.line}>{text}</p>;
  }
  return (
    <button
      ref={nameButton}
      type="button"
      className={styles.line}
      aria-label={NAME_COPY.change(own.name)}
      onClick={own.edit}
    >
      {text}
      <PencilIcon size={14} strokeWidth={1.8} />
    </button>
  );
}

/** Who is signed in. Someone without a name goes by their email, which then shows once. */
export function Person({ own, nameButton }: PersonProps): JSX.Element {
  const account = useAccount();
  const email = account === null || account.email === own.name ? null : account.email;
  const below = email === null ? null : <p className={styles.email}>{email}</p>;
  return (
    <div className={styles.person} data-alone={email === null || undefined}>
      <span className={styles.face}>
        <PersonIcon size={20} strokeWidth={1.6} />
      </span>
      {own.editing ? (
        <NameForm own={own}>{below}</NameForm>
      ) : (
        <div className={styles.who}>
          <Name own={own} nameButton={nameButton} />
          {below}
        </div>
      )}
    </div>
  );
}
