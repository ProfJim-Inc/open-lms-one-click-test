'use client';

import { ErrorCard, type ErrorCardProps } from './_ui/ErrorCard';
import { StateMain } from './_ui/StateCard.styles';

// Catches a failure in the shell itself, where there is no frame to draw the message in.
export default function AdminError(props: ErrorCardProps) {
  return (
    <StateMain>
      <ErrorCard {...props} />
    </StateMain>
  );
}
