'use client';

import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import { MakerProvider } from '@open-lms/maker-ui';
import type { ReactNode } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AppRouterCacheProvider>
      <MakerProvider>{children}</MakerProvider>
    </AppRouterCacheProvider>
  );
}
