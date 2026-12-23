'use client';

import type { JSX } from 'react';
import type { Pictured } from './picture';
import { useCoursePicture } from './useCoursePicture';

/** A course's picture. It is decoration next to the name, so it says nothing itself. */
export function CoursePicture({ course }: { course: Pictured }): JSX.Element {
  return <img src={useCoursePicture(course)} alt="" />;
}
