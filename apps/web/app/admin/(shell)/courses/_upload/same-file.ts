import type { VideoUpload } from '@open-lms/contracts';

// A browser cannot keep a chosen file for the next visit, only a note of when it last changed.
const keyOf = (uploadId: string): string => `lms.video-upload.${uploadId}`;

/** Storage can be full or turned off; an upload works without the note. */
function quietly<T>(run: () => T): T | null {
  try {
    return run();
  } catch {
    return null;
  }
}

export const remember = (uploadId: string, file: File): void => {
  quietly(() => window.localStorage.setItem(keyOf(uploadId), String(file.lastModified)));
};

export const forget = (uploadId: string): void => {
  quietly(() => window.localStorage.removeItem(keyOf(uploadId)));
};

/**
 * The open upload this file belongs to. Name and size must match, and the date too when this
 * browser started the upload: parts of two different files would make one broken video.
 */
export function uploadOf(file: File, open: readonly VideoUpload[]): VideoUpload | null {
  const name = file.name.trim();
  return (
    open.find((upload) => {
      const noted = quietly(() => window.localStorage.getItem(keyOf(upload.uploadId)));
      const sameDate = noted === null || noted === String(file.lastModified);
      return upload.fileName === name && upload.byteSize === file.size && sameDate;
    }) ?? null
  );
}
