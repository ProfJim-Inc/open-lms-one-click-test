import { adminData } from '../../../_guard/admin-data';
import { refusedAnswer } from '../_data/answer';
import { readData } from '../_data/read';

export const dynamic = 'force-dynamic';

// Reads go through a GET route rather than server actions: Next.js runs server actions one at a
// time, so opening a unit would wait behind a search being typed.
export const GET = adminData('organisation', readData, refusedAnswer);
