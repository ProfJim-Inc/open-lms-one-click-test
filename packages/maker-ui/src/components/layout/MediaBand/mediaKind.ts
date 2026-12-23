const VIDEO_EXTENSIONS: readonly string[] = ['mp4', 'webm', 'mov', 'm4v'];

/** True when the url's path, past any query or hash, ends in a video extension. */
export function isVideoUrl(url: string): boolean {
  const path = url.split(/[?#]/)[0] ?? '';
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return path.includes('.') && VIDEO_EXTENSIONS.includes(ext);
}
