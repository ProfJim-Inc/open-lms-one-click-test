import { describe, expect, it } from 'vitest';
import { createWatchMeter } from '../watch-meter';

const SECOND = 1000;
/** A meter with helpers that move the wall clock and the video position together. */
function playing(startTotal = 0) {
  const meter = createWatchMeter(startTotal);
  let now = 0;
  let position = 0;
  let rate = 1;
  const sample = () => meter.sample({ position, rate, now });
  return {
    meter,
    total: () => Math.round(meter.total() * 1000) / 1000,
    /** The video plays for this long by the wall clock, sampled four times a second. */
    play(seconds: number) {
      sample();
      for (let passed = 0; passed < seconds * 4; passed += 1) {
        now += SECOND / 4;
        position += rate / 4;
        sample();
      }
    },
    /** Wall time passes while the video stands still. */
    wait(seconds: number) {
      now += seconds * SECOND;
    },
    pause: () => meter.rest({ position, rate, now }),
    /** The learner drags the position: the browser says `seeking`, then plays on from there. */
    seek(to: number) {
      position = to;
      meter.rest();
    },
    /** The browser says `ratechange` once the new speed is in force. */
    speed(next: number) {
      rate = next;
      sample();
    },
    /** The video plays on with no sample taken. */
    drift(seconds: number) {
      now += seconds * SECOND;
      position += seconds * rate;
    },
    /** One late sample: wall time and position both moved since the last one. */
    jump(wallSeconds: number, positionSeconds: number) {
      now += wallSeconds * SECOND;
      position += positionSeconds;
      sample();
    },
  };
}

describe('the play time a video player counts', () => {
  it('starts from what the server had credited at launch', () => {
    expect(playing(120).total()).toBe(120);
  });

  it('counts every second played at normal speed', () => {
    const video = playing();
    video.play(10);
    expect(video.total()).toBe(10);
  });

  it('counts nothing while paused', () => {
    const video = playing();
    video.play(10);
    video.pause();
    video.wait(600);
    video.play(5);
    expect(video.total()).toBe(15);
  });

  it('counts the stretch that was open when the video paused', () => {
    const video = playing();
    video.play(1);
    video.jump(0.2, 0.2);
    video.pause();
    expect(video.total()).toBe(1.2);
  });

  it('counts nothing for seeking forward', () => {
    const video = playing();
    video.play(10);
    video.seek(500);
    video.play(5);
    expect(video.total()).toBe(15);
  });

  it('counts a part watched again after seeking back', () => {
    const video = playing();
    video.play(10);
    video.seek(0);
    video.play(10);
    expect(video.total()).toBe(20);
  });

  it('counts nothing for a jump in position the browser never called a seek', () => {
    const video = playing();
    video.play(10);
    video.jump(0.25, 300);
    video.play(5);
    expect(video.total()).toBe(15);
  });

  it('counts nothing for a position that moves backwards', () => {
    const video = playing();
    video.play(10);
    video.jump(0.25, -8);
    expect(video.total()).toBe(10);
  });

  it('counts real time, not video time, at double speed', () => {
    const video = playing();
    video.speed(2);
    video.play(10);
    expect(video.total()).toBe(10);
  });

  it('counts video time at half speed', () => {
    const video = playing();
    video.speed(0.5);
    video.play(10);
    expect(video.total()).toBe(5);
  });

  it('closes the stretch at the old speed when the speed changes', () => {
    const video = playing();
    video.play(4);
    video.drift(1);
    video.speed(2);
    video.play(4);
    expect(video.total()).toBe(9);
  });

  it('counts a hidden tab that kept playing, however rarely it is sampled', () => {
    const video = playing();
    video.play(2);
    video.jump(60, 60);
    expect(video.total()).toBe(62);
  });

  it('counts only what played when the laptop slept between two samples', () => {
    const video = playing();
    video.play(10);
    video.jump(3600, 0.2);
    expect(video.total()).toBe(10.2);
  });

  it('takes a higher total from the server', () => {
    const video = playing(10);
    video.meter.adopt(40);
    expect(video.total()).toBe(40);
  });

  it('keeps its own total when the server is behind', () => {
    const video = playing(10);
    video.play(5);
    video.meter.adopt(12);
    expect(video.total()).toBe(15);
  });

  it('never goes past a whole day', () => {
    const video = playing(86_399);
    video.play(10);
    expect(video.total()).toBe(86_400);
  });
});
