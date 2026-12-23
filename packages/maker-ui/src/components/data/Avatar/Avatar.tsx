import type { JSX } from 'react';
import { AvatarRoot } from './Avatar.styles';
import type { AvatarProps } from './Avatar.types';
import { initialsOf } from './initials';

/** A person's initials in a circle. Decoration only: the name goes beside it. */
export function Avatar({ name, picture, ...root }: AvatarProps): JSX.Element {
  return (
    <AvatarRoot aria-hidden="true" {...root}>
      {picture ?? initialsOf(name)}
    </AvatarRoot>
  );
}
