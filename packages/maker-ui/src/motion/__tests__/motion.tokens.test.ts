import { describe, expect, it } from 'vitest';
import { makerAdditiveTokens, makerTokens } from '../../theme/tokens';
import {
  motionDurations,
  motionEasings,
  motionMs,
  motionRise,
  motionStagger,
} from '../motion.tokens';

describe('motion tokens', () => {
  it.each([
    ['instant', 0],
    ['quick', makerTokens.motion.duration.quick],
    ['standard', makerTokens.motion.duration.open],
    ['emphasised', makerTokens.motion.duration.reveal],
    ['shimmer', makerAdditiveTokens.motionExtras.duration.shimmer],
  ] as const)('derives the %s duration from the tokens', (name, ms) => {
    expect(motionDurations[name]).toBe(ms);
  });

  it('keeps the Maker standard curve and the v14 curves', () => {
    expect(motionEasings.standard).toBe(makerTokens.motion.easing.standard);
    expect(motionEasings.emphasised).toBe(makerAdditiveTokens.motionExtras.easing.emphasised);
    expect(motionEasings.decelerate).toBe(makerAdditiveTokens.motionExtras.easing.decelerate);
  });

  it('keeps the shimmer calm: a slow cycle on a gentle sine in-out curve', () => {
    expect(motionDurations.shimmer).toBeGreaterThanOrEqual(2400);
    expect(motionEasings.shimmer).toBe('cubic-bezier(0.45, 0, 0.55, 1)');
  });

  it('exposes the stagger step and rise distance', () => {
    expect(motionStagger).toBe(50);
    expect(motionRise).toBe(10);
  });

  it('formats a duration as CSS time', () => {
    expect(motionMs('quick')).toBe('150ms');
  });
});
