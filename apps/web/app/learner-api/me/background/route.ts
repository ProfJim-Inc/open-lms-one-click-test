import { readPicture } from '../../../_api/brand';
import { learnerPicture } from '../../learner-route';

export const GET = learnerPicture(() => readPicture('background'));
