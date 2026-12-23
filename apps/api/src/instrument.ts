import { initTracing } from '@open-lms/logger';

// Preloaded with `node --import`; index.ts also imports it as a fallback for runs without the preload.
initTracing({ serviceName: 'open-lms-api' });
