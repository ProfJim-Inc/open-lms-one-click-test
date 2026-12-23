import { IMPORT_MEDIA_TYPE, ImportCheckResponse, ImportResponse } from '@open-lms/contracts';
import { z } from 'zod';
import { putFile } from '../../courses/_upload/put-file';

const Refusal = z.object({
  error: z.object({ code: z.string(), paths: z.array(z.string()).optional() }),
});

export interface Refused {
  ok: false;
  /** One of the API's codes, or `unreachable`, `unexpected` or `file_unreadable`. */
  code: string;
  problems: string[];
}
export type SendEnd<T> = { ok: true; answer: T } | Refused;
export type Send<T> = (bytes: Blob, signal: AbortSignal) => Promise<SendEnd<T>>;

export const refusal = (code: string, problems: string[] = []): Refused => ({
  ok: false,
  code,
  problems,
});

const sender =
  <T>(url: string, shape: z.ZodType<T>): Send<T> =>
  async (bytes, signal) => {
    const end = await putFile({ url, type: IMPORT_MEDIA_TYPE, bytes }, () => undefined, signal);
    if (end.kind !== 'answered') {
      return refusal(end.kind === 'lost' ? 'unreachable' : 'file_unreadable');
    }
    if (end.good) {
      const answer = shape.safeParse(end.json);
      return answer.success ? { ok: true, answer: answer.data } : refusal('unexpected');
    }
    const said = Refusal.safeParse(end.json);
    return said.success
      ? refusal(said.data.error.code, said.data.error.paths)
      : refusal('unexpected');
  };

export const sendCheck = sender('/admin-api/people/import/check', ImportCheckResponse);
export const sendImport = sender('/admin-api/people/import', ImportResponse);
