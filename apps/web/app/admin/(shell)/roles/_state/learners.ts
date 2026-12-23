import 'server-only';
import { fetchOverview } from '../../../../_api/overview';

// The page can do without the number, so it does not wait long for it.
const WAIT_MS = 2_000;

/** How many can learn: every active person. Null when it could not be counted for everyone. */
export async function countLearners(): Promise<number | null> {
  const answer = await fetchOverview(WAIT_MS);
  if (!answer.ok || answer.data.people.state !== 'ready') {
    return null;
  }
  const { covers, figures } = answer.data.people;
  return covers.units === 'all' ? figures.active : null;
}
