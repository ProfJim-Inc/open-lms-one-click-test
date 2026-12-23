import { describe, expect, it } from 'vitest';
import { CourseContentInput } from '../content.js';
import {
  CreateVideoUploadBody,
  MAX_VIDEO_PARTS,
  VIDEO_PART_BYTES,
  VideoPartParams,
} from '../video.js';

describe('starting a video upload', () => {
  it('takes a plain file name and a size', () => {
    expect(CreateVideoUploadBody.parse({ fileName: ' Week 1.mp4 ', byteSize: 10 })).toEqual({
      fileName: 'Week 1.mp4',
      byteSize: 10,
    });
  });

  it.each([
    ['an empty name', { fileName: ' ', byteSize: 10 }],
    ['a path', { fileName: 'videos/a.mp4', byteSize: 10 }],
    ['a Windows path', { fileName: 'C:\\a.mp4', byteSize: 10 }],
    ['a control character', { fileName: 'a\u0007.mp4', byteSize: 10 }],
    ['a name over 255', { fileName: `${'a'.repeat(256)}`, byteSize: 10 }],
    ['an empty file', { fileName: 'a.mp4', byteSize: 0 }],
    ['a fraction of a byte', { fileName: 'a.mp4', byteSize: 1.5 }],
    [
      'more than S3 can hold in one upload',
      { fileName: 'a.mp4', byteSize: VIDEO_PART_BYTES * MAX_VIDEO_PARTS + 1 },
    ],
    ['a type the client chose', { fileName: 'a.mp4', byteSize: 10, contentType: 'video/mp4' }],
  ])('refuses %s', (_, body) => {
    expect(CreateVideoUploadBody.safeParse(body).success).toBe(false);
  });
});

describe('a part number', () => {
  it.each(['0', '10001', '1.5', 'x'])('refuses %s', (partNumber) => {
    const uploadId = '0d9c3b49-8a51-4d39-9d4e-4f7b4b9f6a11';
    expect(VideoPartParams.safeParse({ uploadId, partNumber }).success).toBe(false);
  });
});

describe('video content kept from an uploaded file', () => {
  it('may leave the address out to keep the file and change the share to watch', () => {
    expect(CourseContentInput.parse({ kind: 'video', completionPercent: 75 })).toEqual({
      kind: 'video',
      durationSeconds: null,
      completionPercent: 75,
    });
  });

  it('refuses a typed length for a file, which has its own', () => {
    expect(CourseContentInput.safeParse({ kind: 'video', durationSeconds: 60 }).success).toBe(
      false,
    );
  });
});
