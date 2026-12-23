import type { Me } from '../../_api/me';
import type { LearnerHome } from './model';

/** Invented data, to see the screen before skills and coaches come from the API. */
export const SAMPLE_ME: Me = {
  id: '00000000-0000-4000-8000-000000000001',
  organisationId: '00000000-0000-4000-8000-000000000002',
  email: 'asha@example.org',
  displayName: 'Asha',
  roles: [],
  permissions: [],
};

export const SAMPLE_HOME: LearnerHome = {
  coach: { name: 'Lily', image: null, href: '/coach' },
  skills: [
    { id: 'lead-generation', title: 'Lead generation', score: 20, href: '/skills/lead-generation' },
    { id: 'discovery-calls', title: 'Discovery calls', score: 0, href: '/skills/discovery-calls' },
    { id: 'closing-deals', title: 'Closing deals', score: null, href: '/skills/closing-deals' },
    {
      id: 'sales-operations',
      title: 'Sales operations',
      score: 50,
      href: '/skills/sales-operations',
    },
  ],
};
