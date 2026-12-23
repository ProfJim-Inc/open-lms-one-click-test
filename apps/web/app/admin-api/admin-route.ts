import 'server-only';

/** The browser's way to the admin API calls: the same same-origin route handlers as the learner's. */
export { learnerRoute as adminRoute } from '../learner-api/learner-route';
