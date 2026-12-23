import type { ImportCheckResponse } from '@open-lms/contracts';
import { forwardImportCheck } from '../../../../_api/people-import';
import { adminRoute } from '../../../admin-route';

export const PUT = adminRoute<ImportCheckResponse>(
  (_input, request) => forwardImportCheck(request),
  { paths: true },
);
