import 'server-only';
import { readMyName } from '../../_api/my-name';
import { usesSample } from '../_home/uses-sample';
import type { LearnerAccount } from '../_themes/types';
import { loadLearner } from './who';

/** The invented learner is in no database, so nothing could be changed. */
async function canChangeName(): Promise<boolean> {
  if (usesSample()) {
    return false;
  }
  const name = await readMyName();
  return name.ok && name.data.canChange;
}

/** What the account menu shows beside the name; null while nobody is signed in. */
export async function loadAccount(): Promise<LearnerAccount | null> {
  const [who, canChange] = await Promise.all([loadLearner(), canChangeName()]);
  return who.kind === 'ok' ? { email: who.me.email, canChangeName: canChange } : null;
}
