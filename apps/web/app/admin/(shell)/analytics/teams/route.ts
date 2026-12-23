import { adminData } from '../../../_guard/admin-data';
import { findTeams } from '../_screen/teams';

export const dynamic = 'force-dynamic';

export const GET = adminData('analytics', findTeams, () => ({ kind: 'failed' }));
