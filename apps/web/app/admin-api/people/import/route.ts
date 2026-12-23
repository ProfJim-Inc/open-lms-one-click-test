import type { ImportResponse } from '@open-lms/contracts';
import { forwardImport } from '../../../_api/people-import';
import { adminRoute } from '../../admin-route';

export const PUT = adminRoute<ImportResponse>((_input, request) => forwardImport(request), {
  paths: true,
});
