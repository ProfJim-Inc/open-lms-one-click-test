import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { computedColour } from '../../../../test/colour';
import { renderMaker } from '../../../../test/render';
import { makerAdditiveTokens } from '../../../../theme';
import { MediaBand } from '../MediaBand';
import { mediaBandExamples } from '../MediaBand.examples';
import { isVideoUrl } from '../mediaKind';

const CLIP = 'https://media.example/clip.mp4';
const IMAGE = 'https://media.example/shot.png';

// The band is aria-hidden by contract, so there is no role or label to query by.
const media = (): HTMLElement | null => document.body.querySelector('video, img');
const spinner = (): HTMLElement | null => screen.queryByRole('progressbar');

describe('MediaBand', () => {
  it('plays a muted looping clip for a video url', () => {
    renderMaker(<MediaBand src={CLIP} poster="https://media.example/still.jpg" />);
    const el = media() as HTMLVideoElement;
    expect(el.tagName).toBe('VIDEO');
    expect(el).toHaveAttribute('loop');
    expect(el).toHaveAttribute('autoplay');
    expect(el.muted).toBe(true);
    expect(el).toHaveAttribute('poster', 'https://media.example/still.jpg');
    expect(el).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows a decorative image for anything else', () => {
    renderMaker(<MediaBand src={IMAGE} />);
    expect(media()?.tagName).toBe('IMG');
    expect(media()).toHaveAttribute('alt', '');
  });

  it('holds the clip still under reduced motion', () => {
    renderMaker(<MediaBand src={CLIP} reducedMotion />);
    expect(media()).not.toHaveAttribute('autoplay');
    expect(media()).not.toHaveAttribute('loop');
  });

  it('spins until the media is ready, then stops', () => {
    renderMaker(<MediaBand src={IMAGE} />);
    expect(spinner()).not.toBeNull();
    act(() => {
      fireEvent.load(media() as HTMLElement);
    });
    expect(spinner()).toBeNull();
  });

  it('removes media that fails, and gives a new src its own chance', () => {
    const { rerender } = renderMaker(<MediaBand src="https://media.example/missing.png" />);
    act(() => {
      fireEvent.error(media() as HTMLElement);
    });
    expect(media()).toBeNull();
    expect(spinner()).toBeNull();
    rerender(<MediaBand src={IMAGE} />);
    expect(media()).toHaveAttribute('src', IMAGE);
  });

  it('leaves an empty band on the card fill when there is no media', () => {
    const { container } = renderMaker(<MediaBand aspectRatio="2 / 1" maxHeight="120px" />);
    expect(media()).toBeNull();
    const band = container.firstElementChild as HTMLElement;
    const fill = makerAdditiveTokens.card.mediaBand.fill;
    expect(getComputedStyle(band).backgroundColor).toBe(computedColour(fill));
    expect(band.style.aspectRatio).toBe('2 / 1');
    expect(band.style.maxHeight).toBe('120px');
    expect(getComputedStyle(band).width).toBe('100%');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(mediaBandExamples)).toEqual([]);
  });
});

describe('isVideoUrl', () => {
  it.each([
    [CLIP, true],
    ['https://media.example/a.webm', true],
    ['https://media.example/a.MOV', true],
    ['https://media.example/a.m4v', true],
    [`${CLIP}?v=2`, true],
    [`${CLIP}#t=3`, true],
    [IMAGE, false],
    ['https://media.example/mp4', false],
  ])('%s is a clip: %s', (url, expected) => {
    expect(isVideoUrl(url)).toBe(expected);
  });
});
