import { adminData } from '../../../_guard/admin-data';
import { exportRefused, exportLearning } from './export';

export const dynamic = 'force-dynamic';

export const GET = adminData('analytics', exportLearning, exportRefused);
