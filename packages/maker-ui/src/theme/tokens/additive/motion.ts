// Motion values v14 adds on top of the Maker motion tokens.
export const motionExtras = {
  // A calm skeleton sheen: a gentle pass, then a short rest, every 2.8 s (v14's 1.6 s felt hurried).
  duration: { shimmer: 2800 },
  stagger: 50,
  rise: 10,
  easing: {
    emphasised: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
    decelerate: 'cubic-bezier(0, 0, 0.2, 1)',
    // Sine in-out: the sheen drifts in and settles out, with no sudden mid-pass speed-up.
    shimmer: 'cubic-bezier(0.45, 0, 0.55, 1)',
  },
} as const;
