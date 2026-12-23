'use client';

import { Button, PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { BrandView } from '../../../../_api/brand';
import { Eyebrow } from '../../../_ui/home-styles';
import { PageStack } from '../../../_ui/parts';
import { BrandFields } from './BrandFields';
import { COPY } from './copy';
import { Outcome } from './Outcome';
import { useBrand } from './use-brand';

export interface BrandScreenProps {
  current: BrandView;
  /** The learner theme's own background picture. */
  standard: string | null;
}

/** The colors, the logo and the picture behind the learner screens. */
export function BrandScreen({ current, standard }: BrandScreenProps): JSX.Element {
  const brand = useBrand(current);
  const publish = (
    <Button
      disabled={!brand.changed}
      loading={brand.busy}
      busyLabel={COPY.publishing}
      onClick={() => void brand.publish()}
    >
      {COPY.publish}
    </Button>
  );
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={<Eyebrow>{COPY.eyebrow}</Eyebrow>}
        title={COPY.title}
        description={brand.changed ? COPY.unpublished : COPY.current}
        actions={publish}
      />
      <Outcome message={brand.message} />
      <BrandFields brand={brand} standard={standard} />
    </PageStack>
  );
}
