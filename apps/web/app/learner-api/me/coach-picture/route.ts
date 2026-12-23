import { readAiCoachPicture } from '../../../_api/ai-coach';
import { learnerPicture } from '../../learner-route';

export const GET = learnerPicture(() => readAiCoachPicture());
