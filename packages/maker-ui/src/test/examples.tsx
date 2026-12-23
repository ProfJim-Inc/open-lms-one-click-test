import { cleanup } from '@testing-library/react';
import type axe from 'axe-core';
import type { MakerExampleSet } from '../examples/types';
import { seriousAxeViolations } from './axe';
import { renderMaker } from './render';

// A whole example set through axe outruns vitest's 5 s default on CI; audits of a large set take this.
export const EXAMPLE_AUDIT_TIMEOUT_MS = 60_000;

export interface ExampleAudit {
  title: string;
  violations: axe.Result[];
}

/** Renders each example of a set alone and collects its serious axe violations. */
export async function auditExampleSet(set: MakerExampleSet): Promise<ExampleAudit[]> {
  const audits: ExampleAudit[] = [];
  for (const example of set.examples) {
    const { container } = renderMaker(example.render());
    audits.push({ title: example.title, violations: await seriousAxeViolations(container) });
    cleanup();
  }
  return audits.filter((audit) => audit.violations.length > 0);
}
