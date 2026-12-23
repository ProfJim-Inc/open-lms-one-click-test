'use server';

import { turnOff, turnOn, type ConnectorChange } from './change';

// Server actions, so Next.js checks that a call comes from this site before it runs. The
// arguments are typed for the screens only: each is read again as untrusted input.
export async function turnOnAction(
  provider: string,
  savedAt: string | null,
  app: unknown,
): Promise<ConnectorChange> {
  return turnOn(provider, savedAt, app);
}

export async function turnOffAction(
  provider: string,
  savedAt: string | null,
): Promise<ConnectorChange> {
  return turnOff(provider, savedAt);
}
