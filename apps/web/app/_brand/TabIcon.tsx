'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

const DEFAULT_ICON = '/maker-icon.svg';
const SIZE = 64;
const IconContext = createContext<((url: string) => void) | null>(null);

/** One tab icon for all routes, including pages outside the two signed-in shells. */
export function TabIcon({ children }: { children: ReactNode }) {
  const [icon, setIcon] = useState(DEFAULT_ICON);
  return (
    <IconContext.Provider value={setIcon}>
      <link rel="icon" href={icon} />
      {children}
    </IconContext.Provider>
  );
}

/** Fit the authenticated logo inside a transparent square without stretching it. */
function squareIcon(image: HTMLImageElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) {
    return DEFAULT_ICON;
  }
  const scale = SIZE / Math.max(image.naturalWidth, image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(image, (SIZE - width) / 2, (SIZE - height) / 2, width, height);
  return canvas.toDataURL('image/png');
}

/** The existing logo URL changes with each publish. Never apply a previous session's result. */
export function OrganizationIcon({ logo }: { logo: string | null }) {
  const setIcon = useContext(IconContext);
  useEffect(() => {
    if (!logo || !setIcon) {
      return;
    }
    let active = true;
    const image = new Image();
    image.src = logo;
    void image
      .decode()
      .then(() => {
        if (active) {
          setIcon(squareIcon(image));
        }
      })
      .catch(() => {
        // An unreadable picture leaves the bundled icon in place.
      });
    return () => {
      active = false;
      setIcon(DEFAULT_ICON);
    };
  }, [logo, setIcon]);
  return null;
}
