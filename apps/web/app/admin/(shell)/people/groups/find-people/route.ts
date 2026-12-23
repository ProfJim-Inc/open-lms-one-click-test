import { adminData } from '../../../../_guard/admin-data';
import { findPeople, notRead } from './find-people';

export const dynamic = 'force-dynamic';

// A GET route, not a server action: Next.js runs server actions one at a time, so adding a
// person would wait behind every search typed before it.
export const GET = adminData('people', findPeople, notRead);
