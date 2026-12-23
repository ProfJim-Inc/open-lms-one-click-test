import { listMyCourses } from '../../../_api/learning';
import { learnerRoute } from '../../learner-route';

const cursorOf = (request: Request): string | undefined =>
  new URL(request.url).searchParams.get('cursor') ?? undefined;

export const GET = learnerRoute((_input, request) => listMyCourses(cursorOf(request)));
