import { adminData } from '../../../../_guard/admin-data';
import { exportCsv } from './export-csv';

export const dynamic = 'force-dynamic';

const FORBIDDEN = 403;

export const GET = adminData('audit', exportCsv, () => new Response(null, { status: FORBIDDEN }));
