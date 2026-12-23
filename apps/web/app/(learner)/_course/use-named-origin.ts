import { useLayoutEffect } from 'react';

/**
 * Lets a form of this page tell another address which site it comes from, and not which page. The
 * app tells other sites nothing, and then a browser posts `Origin: null`, which a launch refuses.
 */
export function useNamedOrigin(needed: boolean): void {
  useLayoutEffect(() => {
    if (!needed) {
      return undefined;
    }
    const policy = document.createElement('meta');
    policy.name = 'referrer';
    policy.content = 'strict-origin';
    document.head.append(policy);
    return () => {
      // Taking it away does not bring the app's own rule back; saying that rule does.
      policy.content = 'same-origin';
      policy.remove();
    };
  }, [needed]);
}
