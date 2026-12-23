import type { NextApiRequest, NextApiResponse } from 'next';
import { answerVideo } from '../../../../app/learner-api/media/answer-video';

// The answer is a video, passed on as it comes: Next has nothing to read or to limit.
export const config = { api: { bodyParser: false, responseLimit: false } };

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { token } = req.query;
  await answerVideo(req, res, typeof token === 'string' ? token : '');
}
