'use client';

import type { VideoUpload } from '@open-lms/contracts';
import { Button } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import * as O from './open-styles';
import * as S from './styles';
import { keptFor, receivedText, UPLOAD_COPY as C } from './upload-copy';

/** Uploads of this course that stopped before the end, to carry on with or throw away. */
export function OpenUploads(props: {
  uploads: readonly VideoUpload[];
  onCancel: (uploadId: string) => void;
}): JSX.Element | null {
  const { uploads, onCancel } = props;
  if (uploads.length === 0) {
    return null;
  }
  return (
    <section aria-label={C.open}>
      <S.Body>
        <S.Title>{C.open}</S.Title>
        <S.Soft>{C.openHint}</S.Soft>
        <O.Open>
          {uploads.map((upload) => (
            <O.OpenRow key={upload.uploadId}>
              <div>
                <S.FileName>{upload.fileName}</S.FileName>
                <S.Soft suppressHydrationWarning>
                  {receivedText(upload)}. {keptFor(upload, Date.now())}.
                </S.Soft>
              </div>
              {upload.state === 'completing' ? null : (
                <Button
                  variant="secondary"
                  aria-label={`${C.cancel}: ${upload.fileName}`}
                  onClick={() => onCancel(upload.uploadId)}
                >
                  {C.cancel}
                </Button>
              )}
            </O.OpenRow>
          ))}
        </O.Open>
      </S.Body>
    </section>
  );
}
