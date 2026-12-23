import 'server-only';
import { loadMe, type MeResult } from '../../_api/me';
import { SAMPLE_ME } from '../_home/sample';
import { usesSample } from '../_home/uses-sample';

/** Who is asking. With sample data on, an invented learner, so no API is needed to see a screen. */
export const loadLearner = async (): Promise<MeResult> =>
  usesSample() ? { kind: 'ok', me: SAMPLE_ME } : loadMe();
