import { type users } from '../schema.js';

export type PersonStatus = (typeof users.$inferSelect)['status'];

export interface RoleHeld {
  role: string;
  sources: string[];
}

// The sign-in id is left out on purpose: it never leaves the database.
export interface PersonRecord {
  id: string;
  email: string;
  displayName: string | null;
  status: PersonStatus;
  hasSignedIn: boolean;
  source: string;
  createdAt: Date;
  updatedAt: Date;
  deactivatedAt: Date | null;
  roles: RoleHeld[];
}

export interface PagePosition {
  sortName: string;
  id: string;
}

export interface PeopleFilter {
  search?: string;
  status?: PersonStatus;
  role?: string;
  /** Only people who hold no role at all, across the organisation or over a unit. */
  noRole?: boolean;
  limit: number;
  after?: PagePosition;
}

export interface PeoplePage {
  people: PersonRecord[];
  next: PagePosition | null;
}

export interface PeopleActor {
  type?: 'person';
  id: string;
  organisationId: string;
  requestId: string;
}

// Passed in, so this package keeps no role list. Asked only about roles read inside the change.
export interface PeoplePolicy {
  mayAct: (actorRoles: string[]) => boolean;
  mayManage: (actorRoles: string[], targetRoles: string[]) => boolean;
  mayAssign: (actorRoles: string[], role: string) => boolean;
  canManageRoles: (roles: string[]) => boolean;
  protectedRole: string;
}

export type Refusal =
  | 'not_found'
  | 'not_allowed'
  | 'above_actor'
  | 'role_above_actor'
  /** A deactivated person is given nothing new; what they hold can still be taken away. */
  | 'deactivated'
  | 'self'
  | 'own_admin_role'
  | 'last_holder'
  | 'email_taken'
  | 'email_fixed'
  /** The next directory sync would undo it. */
  | 'name_from_directory';

export type Outcome = { ok: true; person: PersonRecord } | { ok: false; refused: Refusal };
