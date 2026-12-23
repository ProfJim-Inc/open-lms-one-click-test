import type { ComponentType } from 'react';
import type { MyCourseKind } from '../../_api/my-course';
import type { AuthPaths } from '../../admin/_ui/StateActions';
import { LinkPlayer } from './LinkPlayer';
import { NoPlayerYet } from './NoPlayerYet';
import { PackagePlayer } from './PackagePlayer';
import type { LivePlayable } from './use-course';
import { VideoPlayer } from './VideoPlayer';

export interface PlayerProps {
  live: LivePlayable;
  paths: AuthPaths;
}

/** The player of each kind of course. A new kind adds its player here and nowhere else. */
export const PLAYERS: Readonly<Record<MyCourseKind, ComponentType<PlayerProps>>> = {
  link: LinkPlayer,
  video: VideoPlayer,
  coach: NoPlayerYet,
  roleplay: NoPlayerYet,
  lti: PackagePlayer,
  scorm: PackagePlayer,
  cmi5: PackagePlayer,
  other: NoPlayerYet,
};
