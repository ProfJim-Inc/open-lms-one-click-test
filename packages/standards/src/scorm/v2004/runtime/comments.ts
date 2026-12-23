import { type ElementEntry, type ElementSpec, field, initialized } from './element.js';
import { RECORDS, TEXT } from './limits.js';
import { type Collection, growing, pastTheEnd } from './records.js';
import { newComment } from './state.js';
import { type Scorm2004Comment } from './types.js';
import { localized, text, timestamp } from './values.js';

const FROM_LEARNER: Collection<Scorm2004Comment> = {
  list: (context) => context.state.commentsFromLearner,
  depth: 0,
  limit: RECORDS.commentsFromLearner,
};

/** RTE 4.2.2: a comment has no id, so whichever part is set first creates it. */
const comment = growing(FROM_LEARNER, newComment);

/** RTE 4.2.3: what the LMS says to the learner. The SCO can only read it. */
function fromLms(key: keyof Scorm2004Comment): ElementSpec {
  return {
    get: (context, [index]) => {
      const record = index === undefined ? undefined : context.settings.commentsFromLms[index];
      return record === undefined ? pastTheEnd() : initialized(record[key]);
    },
  };
}

export const COMMENT_ELEMENTS: readonly ElementEntry[] = [
  ['cmi.comments_from_learner.0.comment', field(comment, 'comment', localized(TEXT.comment))],
  ['cmi.comments_from_learner.0.location', field(comment, 'location', text(TEXT.commentLocation))],
  ['cmi.comments_from_learner.0.timestamp', field(comment, 'timestamp', timestamp)],
  ['cmi.comments_from_lms.0.comment', fromLms('comment')],
  ['cmi.comments_from_lms.0.location', fromLms('location')],
  ['cmi.comments_from_lms.0.timestamp', fromLms('timestamp')],
];
