export type DeltaDirection = 'up' | 'down' | 'flat';
export type DeltaTone = 'positive' | 'negative' | 'neutral';

/** Words read before the amount; translate them per locale. */
export interface DeltaWords {
  up: string;
  down: string;
  flat: string;
}

export interface StatDeltaInput {
  /** The change; its sign sets the direction. */
  value: number;
  /** Which way is good. Defaults to up; `none` keeps every change neutral. */
  goodDirection?: 'up' | 'down' | 'none';
  /** Comparison read after the amount, e.g. "on last week". */
  period?: string;
  locale?: string;
  /** Intl options for the amount; defaults to one decimal. */
  format?: Intl.NumberFormatOptions;
  words?: DeltaWords;
}

export interface StatDeltaView {
  direction: DeltaDirection;
  tone: DeltaTone;
  /** Signed, visible amount: "+6%". */
  text: string;
  /** Full sentence for assistive tech: "Up 6% on last week". */
  srText: string;
}

export const defaultDeltaWords: DeltaWords = { up: 'Up', down: 'Down', flat: 'No change' };

const DEFAULT_FORMAT: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };

function directionOf(rounded: string, value: number): DeltaDirection {
  if (Number(rounded) === 0 || value === 0) {
    return 'flat';
  }
  return value > 0 ? 'up' : 'down';
}

function toneOf(direction: DeltaDirection, good: StatDeltaInput['goodDirection']): DeltaTone {
  if (direction === 'flat' || good === 'none') {
    return 'neutral';
  }
  return direction === (good ?? 'up') ? 'positive' : 'negative';
}

/** Visible and spoken forms of a stat change, with its tone. */
export function deltaView(input: StatDeltaInput): StatDeltaView {
  const options = { ...DEFAULT_FORMAT, ...input.format };
  const plain = new Intl.NumberFormat('en-US', {
    ...options,
    style: 'decimal',
    useGrouping: false,
  });
  const scale = options.style === 'percent' ? 100 : 1;
  const direction = directionOf(plain.format(input.value * scale), input.value);
  const words = input.words ?? defaultDeltaWords;
  const amount = new Intl.NumberFormat(input.locale, options);
  if (direction === 'flat') {
    return { direction, tone: 'neutral', text: amount.format(0), srText: words.flat };
  }
  const text = new Intl.NumberFormat(input.locale, { ...options, signDisplay: 'always' }).format(
    input.value,
  );
  const spoken = [words[direction], amount.format(Math.abs(input.value)), input.period];
  return {
    direction,
    tone: toneOf(direction, input.goodDirection),
    text,
    srText: spoken.filter(Boolean).join(' '),
  };
}
