'use client';

import { Spinner } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { Card, VisuallyHidden } from '../../../_ui/parts';
import { LoadingBox } from './styles';

/** Stands where the unit card will be; the tree beside it is already usable. */
export function UnitLoading(): JSX.Element {
  return (
    <Card>
      <LoadingBox role="status">
        <Spinner />
        <VisuallyHidden>Loading the unit</VisuallyHidden>
      </LoadingBox>
    </Card>
  );
}
