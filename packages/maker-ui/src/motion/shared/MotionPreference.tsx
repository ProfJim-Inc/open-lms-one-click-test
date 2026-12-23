import { createContext, useContext } from 'react';
import type { JSX, ReactNode } from 'react';
import { useReducedMotion } from '../../hooks';

const ForcedReducedMotion = createContext(false);

export interface MotionPreferenceProps {
  children: ReactNode;
  /** Forces the static, motion-free rendering below this point (previews, tests, settings). */
  reducedMotion?: boolean;
}

/** Forces reduced motion for a subtree; a nested provider can add forcing but never lift it. */
export function MotionPreference({
  children,
  reducedMotion = false,
}: MotionPreferenceProps): JSX.Element {
  const inherited = useContext(ForcedReducedMotion);
  return (
    <ForcedReducedMotion.Provider value={inherited || reducedMotion}>
      {children}
    </ForcedReducedMotion.Provider>
  );
}

/** True when the OS asks for reduced motion or a `MotionPreference` forces it. */
export function useMotionReduced(): boolean {
  const system = useReducedMotion();
  const forced = useContext(ForcedReducedMotion);
  return system || forced;
}
