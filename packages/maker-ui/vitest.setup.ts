import type {} from '@testing-library/jest-dom/vitest';
import * as jestDomMatchers from '@testing-library/jest-dom/matchers';
import { expect } from 'vitest';

// Register against this package's Vitest instance, as the other workspace packages do. The
// `/vitest` adapter imports `expect` from inside jest-dom's dependency context; in this multi-version
// pnpm workspace that resolves a second Vitest module, and every snapshot then fails with "The
// snapshot state for … is not found" (publicSurface.snapshot.test.tsx on main, 3 Dec 2026). The
// type-only import above keeps the matcher types and is erased at runtime.
expect.extend(jestDomMatchers);
