// `findBy` and `waitFor` give up after one second by default, which a busy runner can take to draw
// a whole screen. A test that passes does not wait any longer for this.
if (typeof document !== 'undefined') {
  const { configure } = await import('@testing-library/react');
  configure({ asyncUtilTimeout: 10_000 });
}

export {};
