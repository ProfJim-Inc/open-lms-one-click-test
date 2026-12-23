/** Every size a screen is built, tested and pictured at. */
export const SIZES = [
  { name: 'phone portrait, small', width: 360, height: 800, shell: 'phone' },
  { name: 'phone portrait', width: 390, height: 844, shell: 'phone' },
  { name: 'phone landscape', width: 844, height: 390, shell: 'phone' },
  { name: 'tablet portrait', width: 768, height: 1024, shell: 'rail' },
  { name: 'tablet landscape', width: 1024, height: 768, shell: 'rail' },
  { name: 'small desktop', width: 1280, height: 720, shell: 'rail' },
  { name: 'desktop', width: 1440, height: 900, shell: 'rail' },
  { name: 'big desktop', width: 1920, height: 1080, shell: 'rail' },
] as const;

/** Windows that break a layout first: 400% zoom, a small phone on its side, a short laptop. */
export const EDGE_SIZES = [
  { name: 'narrowest', width: 320, height: 640, shell: 'phone' },
  { name: 'small phone landscape', width: 800, height: 360, shell: 'phone' },
  { name: 'short laptop', width: 1024, height: 600, shell: 'rail' },
] as const;
