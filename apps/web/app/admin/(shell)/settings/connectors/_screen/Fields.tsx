'use client';

import type { ConnectorAppBody } from '@open-lms/contracts';
import { CopyButton, TextField } from '@open-lms/maker-ui';
import type { JSX } from 'react';

interface FieldsProps {
  value: ConnectorAppBody;
  returnUrl: string;
  /** What is typed while it is being saved would be lost. */
  disabled: boolean;
  onChange: (value: ConnectorAppBody) => void;
}

export function AppFields(props: FieldsProps): JSX.Element {
  const { returnUrl, value, disabled, onChange } = props;
  return (
    <>
      <TextField
        label="Return address"
        hint="Enter this as the redirect address of the app."
        value={returnUrl}
        readOnly
      />
      <div>
        <CopyButton size="sm" variant="secondary" text={returnUrl} label="Copy address" />
      </div>
      <TextField
        label="Client ID"
        value={value.clientId}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange({ ...value, clientId: event.target.value })}
      />
      <TextField
        label="Client secret"
        type="password"
        hint="It is stored encrypted and never shown again."
        value={value.clientSecret}
        disabled={disabled}
        autoComplete="new-password"
        onChange={(event) => onChange({ ...value, clientSecret: event.target.value })}
      />
    </>
  );
}
