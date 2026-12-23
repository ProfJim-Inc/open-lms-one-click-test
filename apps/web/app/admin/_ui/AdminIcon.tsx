'use client';

import { createIcon, MakerIcon, type MakerIconComponent } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { AdminIconName, AdminOwnIconName } from '../_menu/menu';

// Glyphs the design system lacks, or draws in a way that misreads at rail size (its gear is a
// ring of rays). Each is one path on the same 24px grid.
const OWN_GLYPHS: Record<AdminOwnIconName, string> = {
  orgTree: 'M9 3h6v4H9z M3 17h6v4H3z M15 17h6v4h-6z M12 7v5 M6 17v-5h12v5',
  cog: 'M10.4 5.2L10.7 2.6L13.3 2.6L13.6 5.2L15.7 6.1L17.7 4.4L19.6 6.3L17.9 8.3L18.8 10.4L21.4 10.7L21.4 13.3L18.8 13.6L17.9 15.7L19.6 17.7L17.7 19.6L15.7 17.9L13.6 18.8L13.3 21.4L10.7 21.4L10.4 18.8L8.3 17.9L6.3 19.6L4.4 17.7L6.1 15.7L5.2 13.6L2.6 13.3L2.6 10.7L5.2 10.4L6.1 8.3L4.4 6.3L6.3 4.4L8.3 6.1z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0z',
  bars: 'M6 19v-5M12 19V6M18 19v-8',
  bookOpen:
    'M12 6.5C10.5 5 8 4.5 4 4.5v13c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-13c-4 0-6.5.5-8 2zM12 6.5v13',
  shieldCheck: 'M12 3L5 6v5.5c0 4.5 3 7.7 7 9c4-1.3 7-4.5 7-9V6zM9 12l2.2 2.2L15 10',
};

const OWN_ICONS = Object.fromEntries(
  Object.entries(OWN_GLYPHS).map(([name, path]) => [name, createIcon(name, path)]),
) as Record<AdminOwnIconName, MakerIconComponent>;

const isOwn = (name: AdminIconName): name is AdminOwnIconName => name in OWN_ICONS;

export function AdminIcon({ name, size }: { name: AdminIconName; size?: number }): JSX.Element {
  if (isOwn(name)) {
    const Own = OWN_ICONS[name];
    return <Own size={size} />;
  }
  return <MakerIcon name={name} size={size} />;
}
