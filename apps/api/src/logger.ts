import { createLogger, type Logger } from '@open-lms/logger';

export const logger: Logger = createLogger({ service: 'api' });
