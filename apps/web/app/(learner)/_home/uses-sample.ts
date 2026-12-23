import 'server-only';

/** Sample data is for development only, so a real install never shows invented scores. */
export const usesSample = (): boolean =>
  process.env.LMS_SAMPLE_LEARNER === 'true' && process.env.NODE_ENV === 'development';
