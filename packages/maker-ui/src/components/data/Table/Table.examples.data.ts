import type { LozengeTone } from '../Lozenge';

export interface ExampleLearner {
  id: string;
  name: string;
  email: string;
  school: string;
  status: 'Active' | 'Invited' | 'Paused';
  minutes: number | null;
  lastSeen: string;
}

export const STATUS_TONE: Record<ExampleLearner['status'], LozengeTone> = {
  Active: 'success',
  Invited: 'info',
  Paused: 'warning',
};

const FIRST = [
  'Maya',
  'Ari',
  'Leo',
  'Zoe',
  'Sam',
  'Ivy',
  'Noah',
  'Ella',
  'Omar',
  'Lena',
  'Kai',
  'Rosa',
];
const LAST = ['Ruiz', 'Chen', 'Park', 'Okafor', 'Silva', 'Novak', 'Haddad', 'Berg'];
const SCHOOLS = ['Northside Middle', 'Lakeview High', 'Hillcrest Elementary'];
const STATUSES: readonly ExampleLearner['status'][] = ['Active', 'Active', 'Invited', 'Paused'];
const SEEN = ['Today', 'Yesterday', '2 days ago', 'Last week', 'Never'];

/** 46 deterministic learners for the table examples. */
export const EXAMPLE_LEARNERS: readonly ExampleLearner[] = Array.from({ length: 46 }, (_, i) => {
  const first = FIRST[i % FIRST.length]!;
  const last = LAST[((i % LAST.length) + Math.floor(i / FIRST.length)) % LAST.length]!;
  const status = STATUSES[i % STATUSES.length]!;
  return {
    id: `learner-${i + 1}`,
    name: `${first} ${last}`,
    email: `${first}.${last}${i + 1}@school.example`.toLowerCase(),
    school: SCHOOLS[i % SCHOOLS.length]!,
    status,
    minutes: status === 'Invited' ? null : 12 + ((i * 37) % 180),
    lastSeen: status === 'Invited' ? 'Never' : SEEN[i % (SEEN.length - 1)]!,
  };
});

export interface ExampleInvoice {
  id: string;
  period: string;
  seats: number;
  amount: number;
  status: 'Paid' | 'Due' | 'Overdue';
}

export const INVOICE_TONE: Record<ExampleInvoice['status'], LozengeTone> = {
  Paid: 'success',
  Due: 'neutral',
  Overdue: 'error',
};

export const EXAMPLE_INVOICES: readonly ExampleInvoice[] = [
  { id: 'inv-1042', period: 'Nov 2026', seats: 1284, amount: 6420, status: 'Due' },
  { id: 'inv-1031', period: 'Oct 2026', seats: 1250, amount: 6250, status: 'Overdue' },
  { id: 'inv-1019', period: 'Sep 2026', seats: 1198, amount: 5990, status: 'Paid' },
  { id: 'inv-1007', period: 'Aug 2026', seats: 960, amount: 4800, status: 'Paid' },
];
