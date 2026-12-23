import type { ConnectorSignIn } from '@open-lms/contracts';
import { startConnection } from '../../../../../_api/connections';
import { learnerRoute } from '../../../../learner-route';

export const POST = learnerRoute<ConnectorSignIn, { provider: string }>(({ params }) =>
  startConnection(params.provider),
);
