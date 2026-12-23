import { createContext, useContext } from 'react';

/** Preview switches a design-system page passes to live examples. */
export interface ExamplePreview {
  /** "Simulate loading": examples with a loading state show it while true. */
  loading: boolean;
}

const ExamplePreviewContext = createContext<ExamplePreview>({ loading: false });

/** Provider for the preview switches; examples read them with `useExamplePreview`. */
export const ExamplePreviewProvider = ExamplePreviewContext.Provider;

export function useExamplePreview(): ExamplePreview {
  return useContext(ExamplePreviewContext);
}
