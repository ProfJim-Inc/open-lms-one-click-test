/** The browser would not copy the link, as on a site without https: the link is said instead. */
export const copyFailed = (link: string): string =>
  `This browser could not copy the link. Copy it from here: ${link}`;
