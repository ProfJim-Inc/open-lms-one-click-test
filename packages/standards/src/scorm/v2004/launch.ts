import { type Scorm2004ItemSettings } from './manifest/types.js';
import { type Scorm2004LaunchSettings } from './runtime/types.js';

export type Scorm2004ItemLaunch = Required<
  Pick<
    Scorm2004LaunchSettings,
    | 'completionThreshold'
    | 'scaledPassingScore'
    | 'maxTimeAllowed'
    | 'timeLimitAction'
    | 'launchData'
    | 'objectiveIds'
  >
>;

/**
 * The launch settings a manifest item gives the run-time (REQ_60.3, REQ_65.3, REQ_70.3,
 * REQ_72.3.3.1, REQ_74.3, REQ_79.3). The caller adds the learner, the mode and the credit.
 */
export function scorm2004ItemLaunchSettings(item: Scorm2004ItemSettings): Scorm2004ItemLaunch {
  return {
    completionThreshold: item.completionThreshold?.threshold ?? null,
    scaledPassingScore: item.primaryObjective?.scaledPassingScore ?? null,
    maxTimeAllowed: item.maxTimeAllowed,
    timeLimitAction: item.timeLimitAction,
    launchData: item.dataFromLms,
    objectiveIds: [...item.objectiveIds],
  };
}
