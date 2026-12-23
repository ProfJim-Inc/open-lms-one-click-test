import 'server-only';
import { ConnectorAppBody } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ApiFailure, ApiResult } from '../../../../../_api/admin-call';
import { removeConnectorApp, saveConnectorApp } from '../../../../../_api/connector-apps';

export type ConnectorChange =
  | { kind: 'done' }
  /** What was typed is empty or holds a space. */
  | { kind: 'invalid' }
  | { kind: 'refused' }
  /** It is not as the page showed it: someone else changed or removed it. */
  | { kind: 'changed' }
  | { kind: 'signed_out' }
  /** No clear answer came, so the change may or may not have been made. */
  | { kind: 'unreachable' }
  | { kind: 'failed' };

const PAGE = '/admin/settings/connectors';
const SavedAt = z.iso.datetime().nullable();
const Provider = z.string().regex(/^[a-z0-9_]{1,64}$/);

function whyNot(failure: ApiFailure): ConnectorChange {
  switch (failure.kind) {
    case 'invalid':
      return { kind: 'invalid' };
    case 'forbidden':
      return { kind: 'refused' };
    case 'signed_out':
    case 'account':
      return { kind: 'signed_out' };
    case 'unavailable':
      // The API turns a caller away before doing anything when it cannot check who they are.
      return { kind: failure.reason === 'auth' ? 'failed' : 'unreachable' };
    case 'conflict':
    case 'not_found':
      return { kind: 'changed' };
    case 'too_broad':
      return { kind: 'failed' };
    default:
      // Something on the way can answer for the API after the change was made.
      return { kind: 'unreachable' };
  }
}

function outcomeOf(result: ApiResult<null>): ConnectorChange {
  if (!result.ok) {
    return whyNot(result);
  }
  revalidatePath(PAGE);
  return { kind: 'done' };
}

/** Lets people connect at a provider, or replaces the app they connect through. */
export async function turnOn(
  provider: unknown,
  savedAt: unknown,
  app: unknown,
): Promise<ConnectorChange> {
  const id = Provider.safeParse(provider);
  const seen = SavedAt.safeParse(savedAt);
  if (!id.success || !seen.success) {
    return { kind: 'failed' };
  }
  const body = ConnectorAppBody.safeParse(app);
  return body.success
    ? outcomeOf(await saveConnectorApp(id.data, seen.data, body.data))
    : { kind: 'invalid' };
}

/** Takes a provider away from everyone. */
export async function turnOff(provider: unknown, savedAt: unknown): Promise<ConnectorChange> {
  const id = Provider.safeParse(provider);
  const seen = SavedAt.safeParse(savedAt);
  return id.success && seen.success
    ? outcomeOf(await removeConnectorApp(id.data, seen.data))
    : { kind: 'failed' };
}
