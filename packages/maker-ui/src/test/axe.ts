import axe from 'axe-core';

/** Runs axe on a rendered container and returns violations at or above `serious`. */
export async function seriousAxeViolations(container: Element): Promise<axe.Result[]> {
  const results = await axe.run(container, { resultTypes: ['violations'] });
  return results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}
