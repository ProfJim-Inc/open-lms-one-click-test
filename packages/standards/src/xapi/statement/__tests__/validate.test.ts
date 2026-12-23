import { describe, expect, it } from 'vitest';
import { type XapiProblem } from '../problems.js';
import { type Statement } from '../types.js';
import { validateXapiStatement, validateXapiStatements } from '../validate.js';
import { isVoidingStatement, voidedStatementId, voidingAppliesTo } from '../voiding.js';

type Body = Record<string, unknown>;

const ACTIVITY_ID = 'http://example.com/activities/geology';
const VERB_ID = 'http://adlnet.gov/expapi/verbs/experienced';
const STATEMENT_ID = 'fd41c918-b88b-4b20-a0a5-a4c32391aaa0';
const OTHER_ID = '7b0b7c0a-3c9c-4d34-9a4f-0e4a6e3e0f11';
const MBOX = 'mailto:learner@example.com';

function statement(extra: Body = {}): Body {
  return {
    actor: { mbox: MBOX },
    verb: { id: VERB_ID, display: { 'en-US': 'experienced' } },
    object: { id: ACTIVITY_ID },
    ...extra,
  };
}

function problemsOf(input: unknown, version?: '1.0.3' | '2.0.0'): XapiProblem[] {
  const result = validateXapiStatement(input, version === undefined ? {} : { version });
  if (result.ok) {
    throw new Error('expected the statement to be rejected');
  }
  return result.problems;
}

function accepted(input: unknown, version?: '1.0.3' | '2.0.0'): Statement {
  const result = validateXapiStatement(input, version === undefined ? {} : { version });
  if (!result.ok) {
    throw new Error(`expected the statement to be accepted: ${JSON.stringify(result.problems)}`);
  }
  return result.statement;
}

function expectProblem(
  input: unknown,
  path: string,
  clause: string,
  version?: '1.0.3' | '2.0.0',
): void {
  const found = problemsOf(input, version);
  expect(found.map((problem) => [problem.path, problem.clause])).toContainEqual([path, clause]);
}

describe('validateXapiStatement: the statement (xAPI Data 2.2, 2.4)', () => {
  it('accepts a minimal statement and returns a copy', () => {
    const input = statement();
    const result = validateXapiStatement(input);
    expect(result).toEqual({ ok: true, statement: input, signed: false });
    expect(result.ok && result.statement).not.toBe(input);
  });

  it('rejects anything that is not a JSON object (Data 2.2)', () => {
    for (const input of [null, [], 'statement', 1, true, undefined]) {
      expect(problemsOf(input)[0]?.path).toBe('');
    }
  });

  it('rejects a statement without actor, verb or object (Data 2.2)', () => {
    for (const key of ['actor', 'verb', 'object']) {
      const input = statement();
      delete input[key];
      expectProblem(input, key, 'xAPI Data 2.2');
    }
  });

  it('rejects a null value outside extensions (Data 2.2)', () => {
    const found = problemsOf(statement({ result: { success: null } }));
    expect(found).toContainEqual(
      expect.objectContaining({ path: 'result.success', code: 'null-value' }),
    );
    expect(problemsOf(statement({ context: null }))[0]?.code).toBe('null-value');
  });

  it('accepts null and any structure inside extensions (Data 4.1)', () => {
    let deep: unknown = 'bottom';
    for (let depth = 0; depth < 10_000; depth += 1) {
      deep = { next: deep };
    }
    const input = statement({
      result: {
        extensions: { 'http://example.com/ext/null': null, 'http://example.com/ext/deep': deep },
      },
    });
    expect(accepted(input).result?.extensions?.['http://example.com/ext/deep']).toBe(deep);
  });

  it('rejects a key the specification does not allow (Data 2.2, 2.4)', () => {
    expectProblem(statement({ score: 1 }), 'score', 'xAPI Data 2.4');
    expectProblem(statement({ objectType: 'Statement' }), 'objectType', 'xAPI Data 2.4');
  });

  it('rejects a key written in the wrong case (Data 2.2)', () => {
    const input = statement();
    input['Actor'] = input['actor'];
    delete input['actor'];
    const found = problemsOf(input);
    expect(found).toContainEqual(
      expect.objectContaining({ path: 'Actor', code: 'wrong-case', clause: 'xAPI Data 2.2' }),
    );
  });

  it('rejects strings where numbers or booleans are required, even numeric ones (Data 2.2)', () => {
    expectProblem(
      statement({ result: { score: { scaled: '0.5' } } }),
      'result.score.scaled',
      'xAPI Data 2.2',
    );
    expectProblem(
      statement({ result: { completion: 'true' } }),
      'result.completion',
      'xAPI Data 2.2',
    );
  });

  it('rejects numbers that are not finite', () => {
    expectProblem(
      statement({ result: { score: { raw: Number.POSITIVE_INFINITY } } }),
      'result.score.raw',
      'xAPI Data 2.2',
    );
  });

  it('rejects an id that is not a UUID in standard form (Data 2.4.1, 4.4)', () => {
    expectProblem(statement({ id: 'not-a-uuid' }), 'id', 'xAPI Data 4.4');
    expectProblem(statement({ id: '' }), 'id', 'xAPI Data 4.4');
    expect(accepted(statement({ id: STATEMENT_ID })).id).toBe(STATEMENT_ID);
  });

  it('accepts a statement without id, timestamp, version or authority: the LRS sets them (Data 2.4)', () => {
    expect(accepted(statement()).id).toBeUndefined();
  });

  it('rejects a timestamp that is not ISO 8601 (Data 4.5)', () => {
    expectProblem(statement({ timestamp: '21/12/2026 10:00' }), 'timestamp', 'xAPI Data 4.5');
    expectProblem(statement({ timestamp: '' }), 'timestamp', 'xAPI Data 4.5');
  });

  it('rejects a negative zero offset, as RFC 3339 4.3 and the ADL conformance suites do (Data 4.5)', () => {
    for (const timestamp of [
      '2026-12-21T10:00:00-00:00',
      '2026-12-21T10:00:00-0000',
      '2026-12-21T10:00:00-00',
    ]) {
      expectProblem(statement({ timestamp }), 'timestamp', 'xAPI Data 4.5');
    }
    accepted(statement({ timestamp: '2026-12-21T10:00:00+00:00' }));
  });

  it('accepts a timestamp without a zone (Data 4.5: SHOULD*) and one in the future (Data 2.4.7)', () => {
    accepted(statement({ timestamp: '2026-12-21T10:00:00' }));
    accepted(statement({ timestamp: '2999-01-01T00:00:00Z' }));
  });

  it('rejects a stored value that is not a timestamp (Data 2.4.8)', () => {
    expectProblem(statement({ stored: 'yesterday' }), 'stored', 'xAPI Data 4.5');
  });

  it('accepts versions starting with 1.0 and rejects others (Data 2.4.10)', () => {
    for (const version of ['1.0.0', '1.0.3', '1.0', '1.0.9']) {
      accepted(statement({ version }));
    }
    for (const version of ['1.1.0', '0.95', '2.0.0', '1.0.x', '']) {
      expectProblem(statement({ version }), 'version', 'xAPI Data 2.4.10');
    }
    expectProblem(statement({ version: 1 }), 'version', 'xAPI Data 2.2');
  });

  it('accepts 2.0.x as well under xAPI 2.0 (IEEE 9274.1.1 4.2.4.2)', () => {
    accepted(statement({ version: '2.0.0' }), '2.0.0');
    accepted(statement({ version: '1.0.3' }), '2.0.0');
    expectProblem(statement({ version: '2.1.0' }), 'version', 'IEEE 9274.1.1 4.2.4.2', '2.0.0');
  });
});

describe('validateXapiStatement: actor (xAPI Data 2.4.2)', () => {
  it('accepts an Agent identified by each kind of identifier (Data 2.4.2.3)', () => {
    for (const actor of [
      { mbox: MBOX },
      { mbox_sha1sum: 'b'.repeat(40), objectType: 'Agent' },
      { openid: 'https://openid.example.com/learner' },
      { account: { homePage: 'https://lms.example.com', name: 'learner-1' }, name: 'A learner' },
    ]) {
      accepted(statement({ actor }));
    }
  });

  it('rejects an Agent with no identifier or with two (Data 2.4.2.1)', () => {
    expectProblem(statement({ actor: { name: 'Nobody' } }), 'actor', 'xAPI Data 2.4.2.1');
    expectProblem(
      statement({ actor: { mbox: MBOX, openid: 'https://openid.example.com/x' } }),
      'actor',
      'xAPI Data 2.4.2.1',
    );
  });

  it('rejects an objectType that is not exactly "Agent" or "Group" (Data 2.2, 2.4.2.1)', () => {
    expectProblem(
      statement({ actor: { objectType: 'agent', mbox: MBOX } }),
      'actor.objectType',
      'xAPI Data 2.4.2.1',
    );
  });

  it('rejects members on an Agent (Data 2.4.2.1)', () => {
    expectProblem(
      statement({ actor: { mbox: MBOX, member: [] } }),
      'actor.member',
      'xAPI Data 2.4.2.1',
    );
  });

  it('rejects malformed identifiers (Data 2.4.2.3)', () => {
    expectProblem(
      statement({ actor: { mbox: 'learner@example.com' } }),
      'actor.mbox',
      'xAPI Data 2.4.2.3',
    );
    expectProblem(
      statement({ actor: { mbox_sha1sum: 'xyz' } }),
      'actor.mbox_sha1sum',
      'xAPI Data 2.4.2.3',
    );
    expectProblem(statement({ actor: { openid: 'openid' } }), 'actor.openid', 'xAPI Data 2.4.2.3');
  });

  it('rejects an account without homePage or name, or with an extra key (Data 2.4.2.4)', () => {
    expectProblem(
      statement({ actor: { account: { name: 'learner-1' } } }),
      'actor.account.homePage',
      'xAPI Data 2.4.2.4',
    );
    expectProblem(
      statement({ actor: { account: { homePage: 'https://lms.example.com' } } }),
      'actor.account.name',
      'xAPI Data 2.4.2.4',
    );
    expectProblem(
      statement({ actor: { account: { homePage: 'lms.example.com', name: 'x' } } }),
      'actor.account.homePage',
      'xAPI Data 2.2',
    );
    expectProblem(
      statement({ actor: { account: { homePage: 'https://lms.example.com', name: 'x', id: 1 } } }),
      'actor.account.id',
      'xAPI Data 2.4.2.4',
    );
  });

  it('accepts anonymous and identified Groups (Data 2.4.2.2)', () => {
    accepted(statement({ actor: { objectType: 'Group', member: [{ mbox: MBOX }] } }));
    accepted(
      statement({
        actor: { objectType: 'Group', mbox: 'mailto:team@example.com', member: [{ mbox: MBOX }] },
      }),
    );
    accepted(
      statement({
        actor: {
          objectType: 'Group',
          account: { homePage: 'https://lms.example.com', name: 'team' },
        },
      }),
    );
  });

  it('rejects an anonymous Group without members and a Group with two identifiers (Data 2.4.2.2)', () => {
    expectProblem(
      statement({ actor: { objectType: 'Group' } }),
      'actor.member',
      'xAPI Data 2.4.2.2',
    );
    expectProblem(
      statement({
        actor: {
          objectType: 'Group',
          mbox: 'mailto:team@example.com',
          openid: 'https://o.example.com/t',
        },
      }),
      'actor',
      'xAPI Data 2.4.2.2',
    );
  });

  it('rejects a Group inside a Group and checks each member (Data 2.4.2.2)', () => {
    const inner = { objectType: 'Group', member: [{ mbox: MBOX }] };
    expectProblem(
      statement({ actor: { objectType: 'Group', member: [inner] } }),
      'actor.member[0]',
      'xAPI Data 2.4.2.2',
    );
    expectProblem(
      statement({ actor: { objectType: 'Group', member: [{ mbox: 'x' }] } }),
      'actor.member[0].mbox',
      'xAPI Data 2.4.2.3',
    );
    expectProblem(
      statement({ actor: { objectType: 'Group', member: { mbox: MBOX } } }),
      'actor.member',
      'xAPI Data 2.2',
    );
  });
});

describe('validateXapiStatement: verb (xAPI Data 2.4.3)', () => {
  it('rejects a verb without an IRI id (Data 2.4.3)', () => {
    expectProblem(statement({ verb: { display: { en: 'did' } } }), 'verb.id', 'xAPI Data 2.4.3');
    expectProblem(statement({ verb: { id: 'experienced' } }), 'verb.id', 'xAPI Data 2.2');
  });

  it('rejects a display that is not a language map (Data 4.2)', () => {
    expectProblem(
      statement({ verb: { id: VERB_ID, display: 'experienced' } }),
      'verb.display',
      'xAPI Data 2.2',
    );
    expectProblem(
      statement({ verb: { id: VERB_ID, display: { en_US: 'experienced' } } }),
      'verb.display.en_US',
      'xAPI Data 4.2',
    );
    expectProblem(
      statement({ verb: { id: VERB_ID, display: { en: 1 } } }),
      'verb.display.en',
      'xAPI Data 2.2',
    );
  });

  it('rejects an extra key on a verb (Data 2.4.3)', () => {
    expectProblem(statement({ verb: { id: VERB_ID, name: 'x' } }), 'verb.name', 'xAPI Data 2.4.3');
  });
});

describe('validateXapiStatement: voiding (xAPI Data 2.3.2)', () => {
  const VOIDED = 'http://adlnet.gov/expapi/verbs/voided';

  it('rejects a voiding statement whose object is not a StatementRef', () => {
    expectProblem(statement({ verb: { id: VOIDED } }), 'object', 'xAPI Data 2.3.2');
  });

  it('accepts a voiding statement whose target is unknown, and reports what it voids', () => {
    const voiding = accepted(
      statement({ verb: { id: VOIDED }, object: { objectType: 'StatementRef', id: OTHER_ID } }),
    );
    expect(isVoidingStatement(voiding)).toBe(true);
    expect(voidedStatementId(voiding)).toBe(OTHER_ID);
    expect(voidingAppliesTo(voiding)).toBe(false);
    expect(voidingAppliesTo(accepted(statement()))).toBe(true);
    expect(voidedStatementId(accepted(statement()))).toBeUndefined();
  });
});

describe('validateXapiStatement: object (xAPI Data 2.4.4)', () => {
  it('reads an object without objectType as an Activity (Data 2.4.4)', () => {
    expectProblem(statement({ object: { mbox: MBOX } }), 'object.mbox', 'xAPI Data 2.4.4.1');
    expectProblem(statement({ object: {} }), 'object.id', 'xAPI Data 2.4.4.1');
  });

  it('rejects an unknown or wrongly cased objectType (Data 2.2, 2.4.4)', () => {
    expectProblem(
      statement({ object: { objectType: 'activity', id: ACTIVITY_ID } }),
      'object.objectType',
      'xAPI Data 2.4.4',
    );
    expectProblem(
      statement({ object: { objectType: 'Statement', id: OTHER_ID } }),
      'object.objectType',
      'xAPI Data 2.4.4',
    );
  });

  it('rejects an Activity id that is not an IRI (Data 2.4.4.1)', () => {
    expectProblem(statement({ object: { id: 'geology' } }), 'object.id', 'xAPI Data 2.2');
  });

  it('checks the Activity definition (Data 2.4.4.1)', () => {
    const definition = (value: Body): Body =>
      statement({ object: { id: ACTIVITY_ID, definition: value } });
    accepted(
      definition({
        name: { 'en-US': 'Geology' },
        description: { 'en-US': 'Rocks' },
        type: 'http://adlnet.gov/expapi/activities/course',
        moreInfo: 'https://example.com/geology',
        extensions: { 'http://example.com/ext': { anything: [1, 2] } },
      }),
    );
    expectProblem(definition({ title: 'x' }), 'object.definition.title', 'xAPI Data 2.4.4.1');
    expectProblem(definition({ type: 'course' }), 'object.definition.type', 'xAPI Data 2.2');
    expectProblem(
      definition({ moreInfo: 'example.com' }),
      'object.definition.moreInfo',
      'xAPI Data 2.2',
    );
    expectProblem(
      definition({ name: { 'en-US': 2 } }),
      'object.definition.name.en-US',
      'xAPI Data 2.2',
    );
  });

  it('rejects extension keys that are not IRIs (Data 4.1)', () => {
    expectProblem(
      statement({ object: { id: ACTIVITY_ID, definition: { extensions: { colour: 'red' } } } }),
      'object.definition.extensions.colour',
      'xAPI Data 4.1',
    );
  });

  it('checks interaction activities (Data 2.4.4.1, Interaction Activities and Components)', () => {
    const interaction = (value: Body): Body =>
      statement({ object: { id: ACTIVITY_ID, definition: value } });
    accepted(
      interaction({
        type: 'http://adlnet.gov/expapi/activities/cmi.interaction',
        interactionType: 'choice',
        correctResponsesPattern: ['golf[,]tetris'],
        choices: [{ id: 'golf', description: { 'en-US': 'Golf' } }, { id: 'tetris' }],
      }),
    );
    expectProblem(
      interaction({ interactionType: 'multiple-choice' }),
      'object.definition.interactionType',
      'xAPI Data 2.4.4.1',
    );
    expectProblem(
      interaction({ interactionType: 'Choice' }),
      'object.definition.interactionType',
      'xAPI Data 2.4.4.1',
    );
    expectProblem(
      interaction({ choices: [{ id: 'a' }] }),
      'object.definition.interactionType',
      'xAPI Data 2.4.4.1',
    );
    expectProblem(
      interaction({ interactionType: 'choice', choices: [{ id: 'a' }, { id: 'a' }] }),
      'object.definition.choices[1].id',
      'xAPI Data 2.4.4.1',
    );
    expectProblem(
      interaction({ interactionType: 'likert', scale: [{}] }),
      'object.definition.scale[0].id',
      'xAPI Data 2.4.4.1',
    );
    expectProblem(
      interaction({ interactionType: 'matching', source: [{ id: 'a', label: 'x' }] }),
      'object.definition.source[0].label',
      'xAPI Data 2.4.4.1',
    );
    expectProblem(
      interaction({ interactionType: 'fill-in', correctResponsesPattern: 'x' }),
      'object.definition.correctResponsesPattern',
      'xAPI Data 2.2',
    );
    expectProblem(
      interaction({ interactionType: 'fill-in', correctResponsesPattern: [1] }),
      'object.definition.correctResponsesPattern[0]',
      'xAPI Data 2.2',
    );
  });

  it('leaves component lists of other interaction types and the pattern syntax alone (Data 2.4.4.1: MAY)', () => {
    accepted(
      statement({
        object: {
          id: ACTIVITY_ID,
          definition: {
            interactionType: 'true-false',
            choices: [{ id: 'x' }],
            correctResponsesPattern: ['[,][,]'],
          },
        },
      }),
    );
  });

  it('requires objectType for an Agent or Group as object (Data 2.4.4.2)', () => {
    accepted(statement({ object: { objectType: 'Agent', mbox: 'mailto:other@example.com' } }));
    accepted(statement({ object: { objectType: 'Group', member: [{ mbox: MBOX }] } }));
    expectProblem(statement({ object: { objectType: 'Agent' } }), 'object', 'xAPI Data 2.4.2.1');
  });

  it('checks a StatementRef (Data 2.4.4.3)', () => {
    accepted(statement({ object: { objectType: 'StatementRef', id: OTHER_ID } }));
    expectProblem(
      statement({ object: { objectType: 'StatementRef' } }),
      'object.id',
      'xAPI Data 2.4.4.3',
    );
    expectProblem(
      statement({ object: { objectType: 'StatementRef', id: ACTIVITY_ID } }),
      'object.id',
      'xAPI Data 4.4',
    );
    expectProblem(
      statement({ object: { objectType: 'StatementRef', id: OTHER_ID, definition: {} } }),
      'object.definition',
      'xAPI Data 2.4.4.3',
    );
  });

  it('accepts a SubStatement and checks it as a statement (Data 2.4.4.3)', () => {
    const sub = {
      objectType: 'SubStatement',
      actor: { mbox: MBOX },
      verb: { id: 'http://example.com/verbs/will-visit' },
      object: { id: ACTIVITY_ID },
      context: { contextActivities: { parent: { id: 'http://example.com/activities/parent' } } },
      timestamp: '2999-01-01T00:00:00Z',
    };
    const result = accepted(
      statement({ verb: { id: 'http://example.com/verbs/planned' }, object: sub }),
    );
    expect(result.object).toMatchObject({
      context: { contextActivities: { parent: [{ id: 'http://example.com/activities/parent' }] } },
    });
    expectProblem(
      statement({ object: { ...sub, actor: { mbox: 'x' } } }),
      'object.actor.mbox',
      'xAPI Data 2.4.2.3',
    );
    expectProblem(
      statement({ object: { ...sub, verb: undefined } }),
      'object.verb',
      'xAPI Data 2.2',
    );
  });

  it('rejects id, stored, version or authority in a SubStatement (Data 2.4.4.3)', () => {
    const sub = {
      objectType: 'SubStatement',
      actor: { mbox: MBOX },
      verb: { id: VERB_ID },
      object: { id: ACTIVITY_ID },
    };
    for (const [key, value] of [
      ['id', OTHER_ID],
      ['stored', '2026-12-21T10:00:00Z'],
      ['version', '1.0.0'],
      ['authority', { mbox: MBOX }],
    ] as const) {
      expectProblem(
        statement({ object: { ...sub, [key]: value } }),
        `object.${key}`,
        'xAPI Data 2.4.4.3',
      );
    }
  });

  it('rejects a SubStatement inside a SubStatement (Data 2.4.4.3)', () => {
    const inner = {
      objectType: 'SubStatement',
      actor: { mbox: MBOX },
      verb: { id: VERB_ID },
      object: { id: ACTIVITY_ID },
    };
    const outer = { ...inner, object: inner };
    expectProblem(statement({ object: outer }), 'object.object', 'xAPI Data 2.4.4.3');
  });
});

describe('validateXapiStatement: result (xAPI Data 2.4.5)', () => {
  it('accepts every result property', () => {
    accepted(
      statement({
        result: {
          score: { scaled: 0.5, raw: 5, min: 0, max: 10 },
          success: true,
          completion: true,
          response: 'golf',
          duration: 'PT1H2M3.45S',
          extensions: { 'http://example.com/ext': 1 },
        },
      }),
    );
  });

  it('rejects a scaled score outside -1..1 (Data 2.4.5.1)', () => {
    expectProblem(
      statement({ result: { score: { scaled: 1.01 } } }),
      'result.score.scaled',
      'xAPI Data 2.4.5.1',
    );
    expectProblem(
      statement({ result: { score: { scaled: -1.5 } } }),
      'result.score.scaled',
      'xAPI Data 2.4.5.1',
    );
    accepted(statement({ result: { score: { scaled: -1 } } }));
  });

  it('rejects raw outside min..max and min not below max (Data 2.4.5.1)', () => {
    expectProblem(
      statement({ result: { score: { raw: 11, max: 10 } } }),
      'result.score.raw',
      'xAPI Data 2.4.5.1',
    );
    expectProblem(
      statement({ result: { score: { raw: -1, min: 0 } } }),
      'result.score.raw',
      'xAPI Data 2.4.5.1',
    );
    expectProblem(
      statement({ result: { score: { min: 10, max: 10 } } }),
      'result.score.min',
      'xAPI Data 2.4.5.1',
    );
    accepted(statement({ result: { score: { raw: 1234 } } }));
  });

  it('rejects an extra key in result or score (Data 2.4.5, 2.4.5.1)', () => {
    expectProblem(statement({ result: { grade: 'A' } }), 'result.grade', 'xAPI Data 2.4.5');
    expectProblem(
      statement({ result: { score: { percent: 50 } } }),
      'result.score.percent',
      'xAPI Data 2.4.5.1',
    );
  });

  it('rejects a duration that is not ISO 8601 (Data 4.6) and accepts finer precision', () => {
    expectProblem(
      statement({ result: { duration: '01:00:00' } }),
      'result.duration',
      'xAPI Data 4.6',
    );
    expectProblem(
      statement({ result: { duration: 'P0003-01-29T04:35:59' } }),
      'result.duration',
      'xAPI Data 4.6',
    );
    accepted(statement({ result: { duration: 'PT1.0001S' } }));
  });

  it('rejects a response that is not a string (Data 2.4.5)', () => {
    expectProblem(statement({ result: { response: 5 } }), 'result.response', 'xAPI Data 2.2');
  });
});

describe('validateXapiStatement: context (xAPI Data 2.4.6)', () => {
  const context = (value: Body, object?: Body): Body =>
    statement({ context: value, ...(object === undefined ? {} : { object }) });

  it('accepts every context property and makes each contextActivities value a list (Data 2.4.6.2)', () => {
    const result = accepted(
      context({
        registration: OTHER_ID,
        instructor: { mbox: 'mailto:teacher@example.com' },
        team: { objectType: 'Group', member: [{ mbox: MBOX }] },
        contextActivities: {
          parent: { id: 'http://example.com/p' },
          grouping: [{ id: 'http://example.com/g' }],
        },
        revision: 'r2',
        platform: 'Example platform',
        language: 'en-GB',
        statement: { objectType: 'StatementRef', id: STATEMENT_ID },
        extensions: { 'http://example.com/ext': true },
      }),
    );
    expect(result.context?.contextActivities).toEqual({
      parent: [{ id: 'http://example.com/p' }],
      grouping: [{ id: 'http://example.com/g' }],
    });
  });

  it('rejects a registration that is not a UUID (Data 2.4.6)', () => {
    expectProblem(context({ registration: '123' }), 'context.registration', 'xAPI Data 4.4');
  });

  it('rejects a team that is not a Group and checks the instructor (Data 2.4.6)', () => {
    expectProblem(context({ team: { mbox: MBOX } }), 'context.team', 'xAPI Data 2.4.6');
    expectProblem(
      context({ instructor: { name: 'Teacher' } }),
      'context.instructor',
      'xAPI Data 2.4.2.1',
    );
  });

  it('rejects other contextActivities keys and values that are not Activities (Data 2.4.6.2)', () => {
    expectProblem(
      context({ contextActivities: { parents: [] } }),
      'context.contextActivities.parents',
      'xAPI Data 2.4.6.2',
    );
    expectProblem(
      context({ contextActivities: { category: [{ id: 'x' }] } }),
      'context.contextActivities.category[0].id',
      'xAPI Data 2.2',
    );
    expectProblem(
      context({ contextActivities: { other: 'x' } }),
      'context.contextActivities.other',
      'xAPI Data 2.2',
    );
  });

  it('rejects revision and platform when the object is not an Activity (Data 2.4.6)', () => {
    const agentObject = { objectType: 'Agent', mbox: MBOX };
    expectProblem(context({ revision: 'r2' }, agentObject), 'context.revision', 'xAPI Data 2.4.6');
    expectProblem(
      context({ platform: 'p' }, { objectType: 'StatementRef', id: OTHER_ID }),
      'context.platform',
      'xAPI Data 2.4.6',
    );
  });

  it('rejects a language that is not RFC 5646 and a statement that is not a StatementRef (Data 2.4.6)', () => {
    expectProblem(context({ language: 'en_GB' }), 'context.language', 'xAPI Data 2.2');
    expectProblem(
      context({ statement: { id: STATEMENT_ID } }),
      'context.statement.objectType',
      'xAPI Data 2.4.4.3',
    );
  });

  it('rejects contextAgents and contextGroups under xAPI 1.0.3 (Data 2.4.6)', () => {
    expectProblem(context({ contextAgents: [] }), 'context.contextAgents', 'xAPI Data 2.4.6');
  });

  it('checks contextAgents and contextGroups under xAPI 2.0 (IEEE 9274.1.1 4.2.2.5)', () => {
    const v2 = '2.0.0';
    const agent = {
      objectType: 'contextAgent',
      agent: { mbox: MBOX },
      relevantTypes: ['http://example.com/types/mentor'],
    };
    const group = {
      objectType: 'contextGroup',
      group: { objectType: 'Group', member: [{ mbox: MBOX }] },
    };
    accepted(context({ contextAgents: [agent], contextGroups: [group] }), v2);
    expectProblem(
      context({ contextAgents: [{ ...agent, objectType: 'Agent' }] }),
      'context.contextAgents[0].objectType',
      'IEEE 9274.1.1 4.2.2.5',
      v2,
    );
    expectProblem(
      context({ contextAgents: [{ ...agent, relevantTypes: [] }] }),
      'context.contextAgents[0].relevantTypes',
      'IEEE 9274.1.1 4.2.2.5',
      v2,
    );
    expectProblem(
      context({ contextAgents: [{ ...agent, relevantTypes: ['abc'] }] }),
      'context.contextAgents[0].relevantTypes[0]',
      'xAPI Data 2.2',
      v2,
    );
    expectProblem(
      context({ contextAgents: [{ objectType: 'contextAgent' }] }),
      'context.contextAgents[0].agent',
      'IEEE 9274.1.1 4.2.2.5',
      v2,
    );
    expectProblem(
      context({ contextAgents: [{ ...agent, agent: { name: 'x' } }] }),
      'context.contextAgents[0].agent',
      'xAPI Data 2.4.2.1',
      v2,
    );
    expectProblem(
      context({ contextGroups: [{ ...group, group: { mbox: MBOX } }] }),
      'context.contextGroups[0].group',
      'IEEE 9274.1.1 4.2.2.5',
      v2,
    );
    expectProblem(
      context({ contextGroups: [{ ...group, extra: 1 }] }),
      'context.contextGroups[0].extra',
      'IEEE 9274.1.1 4.2.2.5',
      v2,
    );
  });
});

describe('validateXapiStatement: authority and attachments (xAPI Data 2.4.9, 2.4.11, 2.6)', () => {
  const attachment = {
    usageType: 'http://example.com/attachment-usage/certificate',
    display: { 'en-US': 'Certificate' },
    contentType: 'application/pdf',
    length: 1024,
    sha2: 'a'.repeat(64),
  };

  it('accepts an Agent authority and a two-Agent Group (Data 2.4.9)', () => {
    accepted(statement({ authority: { mbox: 'mailto:lrs@example.com' } }));
    accepted(
      statement({
        authority: {
          objectType: 'Group',
          member: [{ mbox: MBOX }, { account: { homePage: 'https://a.example.com', name: 'app' } }],
        },
      }),
    );
  });

  it('rejects a Group authority without exactly two members (Data 2.4.9)', () => {
    expectProblem(
      statement({ authority: { objectType: 'Group', member: [{ mbox: MBOX }] } }),
      'authority',
      'xAPI Data 2.4.9',
    );
  });

  it('accepts attachment metadata and flags a signature (Data 2.4.11, 2.6)', () => {
    expect(validateXapiStatement(statement({ attachments: [attachment] }))).toMatchObject({
      ok: true,
      signed: false,
    });
    const signature = {
      ...attachment,
      usageType: 'http://adlnet.gov/expapi/attachments/signature',
      contentType: 'application/octet-stream',
    };
    expect(validateXapiStatement(statement({ attachments: [signature] }))).toMatchObject({
      ok: true,
      signed: true,
    });
  });

  it('rejects an attachment without a required property (Data 2.4.11)', () => {
    for (const key of ['usageType', 'display', 'contentType', 'length', 'sha2']) {
      const incomplete: Body = { ...attachment };
      delete incomplete[key];
      expectProblem(
        statement({ attachments: [incomplete] }),
        `attachments[0].${key}`,
        'xAPI Data 2.4.11',
      );
    }
  });

  it('rejects malformed attachment values (Data 2.4.11)', () => {
    expectProblem(
      statement({ attachments: [{ ...attachment, length: 1.5 }] }),
      'attachments[0].length',
      'xAPI Data 2.4.11',
    );
    expectProblem(
      statement({ attachments: [{ ...attachment, length: -1 }] }),
      'attachments[0].length',
      'xAPI Data 2.4.11',
    );
    expectProblem(
      statement({ attachments: [{ ...attachment, sha2: 'xyz' }] }),
      'attachments[0].sha2',
      'xAPI Data 2.4.11',
    );
    expectProblem(
      statement({ attachments: [{ ...attachment, contentType: 'pdf' }] }),
      'attachments[0].contentType',
      'xAPI Data 2.4.11',
    );
    expectProblem(
      statement({ attachments: [{ ...attachment, fileUrl: 'file' }] }),
      'attachments[0].fileUrl',
      'xAPI Data 2.2',
    );
    expectProblem(statement({ attachments: attachment }), 'attachments', 'xAPI Data 2.2');
  });
});

describe('validateXapiStatement: hostile input', () => {
  it('keeps a __proto__ key as data in the copy', () => {
    const input = JSON.parse(
      `{"actor":{"mbox":"${MBOX}"},"verb":{"id":"${VERB_ID}","display":{"en":"x"}},"object":{"id":"${ACTIVITY_ID}"},"context":{"contextActivities":{"parent":{"id":"${ACTIVITY_ID}"}},"extensions":{"http://example.com/e":{"__proto__":{"polluted":true}}}}}`,
    ) as unknown;
    const result = accepted(input);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });

  it('caps the problems and the text it repeats', () => {
    const display: Record<string, string> = {};
    for (let index = 0; index < 500; index += 1) {
      display[`bad_${index}_${'x'.repeat(500)}`] = 'x';
    }
    const found = problemsOf(statement({ verb: { id: VERB_ID, display } }));
    expect(found).toHaveLength(101);
    expect(found.at(-1)?.code).toBe('too-many-problems');
    expect(Math.max(...found.map((problem) => problem.path.length))).toBeLessThanOrEqual(303);
  });
});

describe('validateXapiStatements (xAPI Communication 2.1.2, 3.2)', () => {
  it('accepts one statement or a list', () => {
    expect(validateXapiStatements(statement())).toMatchObject({
      ok: true,
      statements: [statement()],
    });
    expect(validateXapiStatements([statement(), statement()])).toMatchObject({
      ok: true,
      signed: [false, false],
    });
    expect(validateXapiStatements([])).toEqual({ ok: true, statements: [], signed: [] });
  });

  it('rejects the whole batch when one statement is rejected, with its index in the path (Communication 3.2)', () => {
    const result = validateXapiStatements([statement(), statement({ actor: {} })]);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.problems[0]?.path).toBe('[1].actor');
  });

  it('keeps the first 100 problems of a batch and counts the rest', () => {
    const problems = (input: unknown): XapiProblem[] => {
      const result = validateXapiStatements(input);
      return result.ok ? [] : result.problems;
    };
    const left = (count: number): unknown => ({
      path: '',
      code: 'too-many-problems',
      clause: '',
      message: `${count} more problems were found and left out of this list.`,
    });
    // An empty statement has three problems: no actor, no verb and no object.
    const batch = problems(Array.from({ length: 40 }, () => ({})));
    expect(batch).toHaveLength(101);
    expect(batch[99]?.path).toBe('[33].actor');
    expect(batch.at(-1)).toEqual(left(20));

    const extra = Object.fromEntries(Array.from({ length: 150 }, (_, n) => [`extra${n}`, n]));
    const crowded = problems([statement(extra), {}]);
    expect(crowded).toHaveLength(101);
    expect(crowded.at(-1)).toEqual(left(53));
    expect(problems(statement(extra)).at(-1)).toEqual(left(50));
  });

  it('adds no count to a batch with exactly 100 problems', () => {
    const extra = Object.fromEntries(Array.from({ length: 97 }, (_, n) => [`extra${n}`, n]));
    const result = validateXapiStatements([statement(extra), {}]);
    expect(!result.ok && result.problems).toHaveLength(100);
    expect(!result.ok && result.problems.at(-1)?.path).toBe('[1].object');
  });

  it('rejects two statements with the same id in one batch (Communication 2.1.2)', () => {
    const result = validateXapiStatements([
      statement({ id: STATEMENT_ID }),
      statement({ id: STATEMENT_ID.toUpperCase() }),
      statement(),
      statement(),
    ]);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.problems).toEqual([
      expect.objectContaining({
        path: '[1].id',
        code: 'duplicate',
        clause: 'xAPI Communication 2.1.2',
      }),
    ]);
  });
});

describe('validateXapiStatement: every nested part is type checked (xAPI Data 2.2)', () => {
  const choice = {
    id: ACTIVITY_ID,
    definition: { interactionType: 'choice', correctResponsesPattern: ['a'], choices: ['a'] },
  };

  function pathsAndCodes(input: unknown, version?: '1.0.3' | '2.0.0'): [string, string][] {
    return problemsOf(input, version).map((problem) => [problem.path, problem.code]);
  }

  it('reports a wrong type, not a crash, wherever an object is required', () => {
    const cases: [Body, string][] = [
      [statement({ actor: { account: 'learner' } }), 'actor.account'],
      [statement({ verb: 'experienced' }), 'verb'],
      [statement({ object: 'geology' }), 'object'],
      [statement({ object: { id: ACTIVITY_ID, definition: 'rocks' } }), 'object.definition'],
      [statement({ object: choice }), 'object.definition.choices[0]'],
      [statement({ result: 'passed' }), 'result'],
      [statement({ result: { score: 7 } }), 'result.score'],
      [statement({ context: 'class' }), 'context'],
      [statement({ context: { contextActivities: 'rocks' } }), 'context.contextActivities'],
      [statement({ context: { team: 'blue' } }), 'context.team'],
      [statement({ context: { instructor: 'ms. stone' } }), 'context.instructor'],
      [statement({ context: { statement: OTHER_ID } }), 'context.statement'],
      [statement({ context: { extensions: [] } }), 'context.extensions'],
      [statement({ authority: 'lrs' }), 'authority'],
    ];
    for (const [input, path] of cases) {
      expect(pathsAndCodes(input), path).toContainEqual([path, 'wrong-type']);
    }
    expect(
      pathsAndCodes(statement({ context: { contextAgents: ['agent'] } }), '2.0.0'),
    ).toContainEqual(['context.contextAgents[0]', 'wrong-type']);
  });

  it('reports a wrong type where a string is required, before any format or value check', () => {
    expect(pathsAndCodes(statement({ verb: { id: 5 } }))).toContainEqual(['verb.id', 'wrong-type']);
    expect(pathsAndCodes(statement({ actor: { mbox: MBOX, name: 5 } }))).toContainEqual([
      'actor.name',
      'wrong-type',
    ]);
    expect(
      pathsAndCodes(statement({ context: { statement: { objectType: 5, id: OTHER_ID } } })),
    ).toContainEqual(['context.statement.objectType', 'wrong-type']);
  });

  it('checks Activities in contextActivities like the object (Data 2.4.4.1, 2.4.6.2)', () => {
    const parent = [{ objectType: 'Agent', id: ACTIVITY_ID }];
    expect(pathsAndCodes(statement({ context: { contextActivities: { parent } } }))).toContainEqual(
      ['context.contextActivities.parent[0].objectType', 'invalid-value'],
    );
  });

  it('checks the language maps of interaction components and attachment descriptions (Data 4.2)', () => {
    const described = {
      ...choice,
      definition: { ...choice.definition, choices: [{ id: 'a', description: { en_US: 'A' } }] },
    };
    expect(pathsAndCodes(statement({ object: described })).map(([, code]) => code)).toContain(
      'invalid-format',
    );
    const attachment = {
      usageType: 'http://example.com/attachment-usage/certificate',
      display: { 'en-US': 'Certificate' },
      description: { en_US: 'Certificate' },
      contentType: 'application/pdf',
      length: 1024,
      sha2: 'a'.repeat(64),
    };
    expect(
      pathsAndCodes(statement({ attachments: [attachment] })).map(([, code]) => code),
    ).toContain('invalid-format');
  });

  it('checks extension keys of the context and the result (Data 4.1)', () => {
    for (const input of [
      statement({ context: { extensions: { 'not an iri': 1 } } }),
      statement({ result: { extensions: { 'not an iri': 1 } } }),
    ]) {
      const found = problemsOf(input);
      expect(found.map((problem) => [problem.code, problem.clause])).toContainEqual([
        'invalid-format',
        'xAPI Data 4.1',
      ]);
    }
  });

  it('refuses an attachment length that is not a whole number of octets (Data 2.4.11)', () => {
    const attachment = {
      usageType: 'http://example.com/attachment-usage/certificate',
      display: { 'en-US': 'Certificate' },
      contentType: 'application/pdf',
      length: 1024,
      sha2: 'a'.repeat(64),
    };
    expect(
      pathsAndCodes(statement({ attachments: [{ ...attachment, length: -1 }] })),
    ).toContainEqual(['attachments[0].length', 'invalid-value']);
    expect(
      pathsAndCodes(statement({ attachments: [{ ...attachment, length: 1.5 }] })),
    ).toContainEqual(['attachments[0].length', 'invalid-value']);
    expect(
      pathsAndCodes(statement({ attachments: [{ ...attachment, length: '1024' }] })),
    ).toContainEqual(['attachments[0].length', 'wrong-type']);
  });

  it('lists exactly the problems found, with no note when nothing was left out', () => {
    expect(pathsAndCodes(statement({ verb: { id: 'experienced' } }))).toEqual([
      ['verb.id', 'invalid-format'],
    ]);
  });

  it('reports contextAgents under 1.0.3 once, without checking inside them', () => {
    expect(pathsAndCodes(statement({ context: { contextAgents: ['agent'] } }))).toEqual([
      ['context.contextAgents', 'unknown-property'],
    ]);
  });

  it('adds no contextActivities to a context that has none', () => {
    const result = accepted(statement({ context: { registration: OTHER_ID } }));
    expect(result.context).toEqual({ registration: OTHER_ID });
  });
});
