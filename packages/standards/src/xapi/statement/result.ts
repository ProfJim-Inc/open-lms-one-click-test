import { DURATION } from './formats.js';
import { checkExtensions } from './maps.js';
import { type Check, data } from './problems.js';
import { type Json, allowOnly, at, formatted, objectAt, present, typed } from './shape.js';

const RESULT = data('2.4.5');
const SCORE = data('2.4.5.1');
const INVALID = 'invalid-value';

function numberAt(check: Check, path: string, score: Json, key: string): number | undefined {
  if (!present(score, key)) {
    return undefined;
  }
  const value = score[key];
  return typed(check, at(path, key), value, 'number') ? (value as number) : undefined;
}

function checkScore(check: Check, path: string, value: unknown): void {
  const score = objectAt(check, path, value);
  if (score === undefined) {
    return;
  }
  allowOnly(check, path, score, ['scaled', 'raw', 'min', 'max'], SCORE);
  const scaled = numberAt(check, path, score, 'scaled');
  if (scaled !== undefined && (scaled < -1 || scaled > 1)) {
    check.report(at(path, 'scaled'), INVALID, SCORE, 'scaled must be between -1 and 1.');
  }
  checkRange(check, path, score);
}

function checkRange(check: Check, path: string, score: Json): void {
  const raw = numberAt(check, path, score, 'raw');
  const min = numberAt(check, path, score, 'min');
  const max = numberAt(check, path, score, 'max');
  if (min !== undefined && max !== undefined && min >= max) {
    check.report(at(path, 'min'), INVALID, SCORE, 'min must be less than max.');
  }
  const belowMin = raw !== undefined && min !== undefined && raw < min;
  const aboveMax = raw !== undefined && max !== undefined && raw > max;
  if (belowMin || aboveMax) {
    check.report(at(path, 'raw'), INVALID, SCORE, 'raw must be between min and max.');
  }
}

/** A Result (Data 2.4.5). */
export function checkResult(check: Check, path: string, value: unknown): void {
  const result = objectAt(check, path, value);
  if (result === undefined) {
    return;
  }
  allowOnly(
    check,
    path,
    result,
    ['score', 'success', 'completion', 'response', 'duration', 'extensions'],
    RESULT,
  );
  if (present(result, 'score')) {
    checkScore(check, at(path, 'score'), result['score']);
  }
  for (const key of ['success', 'completion']) {
    if (present(result, key)) {
      typed(check, at(path, key), result[key], 'boolean');
    }
  }
  if (present(result, 'response')) {
    typed(check, at(path, 'response'), result['response'], 'string');
  }
  if (present(result, 'duration')) {
    formatted(check, at(path, 'duration'), result['duration'], DURATION);
  }
  if (present(result, 'extensions')) {
    checkExtensions(check, at(path, 'extensions'), result['extensions']);
  }
}
