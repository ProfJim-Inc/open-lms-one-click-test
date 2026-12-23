import type { AuditEvent } from '@open-lms/contracts';
import { PERSON_ID } from './people';

/** Maria Santos gives Farid Haddad the author role, changed by what a test passes. */
export function anAuditEvent(changes: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: '44444444-4444-4444-8444-000000000001',
    at: '2026-12-01T09:30:00.123456Z',
    action: 'role.given',
    actor: {
      type: 'person',
      id: '2e7b1c9a-4f3d-4b6e-9a1c-8d5f6e7a9b10',
      name: 'Maria Santos',
      status: 'active',
    },
    subject: { type: 'person', id: PERSON_ID, name: 'Farid Haddad', status: 'active' },
    details: { role: 'author' },
    requestId: null,
    ...changes,
  };
}
