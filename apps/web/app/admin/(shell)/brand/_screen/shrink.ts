import { PICTURE_MAX_BYTES, PictureType, type PictureBody } from '@open-lms/contracts';

/** Tried in order until one is small enough. The first fits almost every picture. */
const TRIES = {
  background: [
    { edge: 2400, quality: 0.82 },
    { edge: 2400, quality: 0.65 },
    { edge: 1800, quality: 0.65 },
    { edge: 1280, quality: 0.5 },
  ],
  logo: [
    { edge: 640, quality: 0.95 },
    { edge: 320, quality: 0.9 },
  ],
  coach: [
    { edge: 1000, quality: 0.9 },
    { edge: 700, quality: 0.8 },
    { edge: 480, quality: 0.8 },
  ],
} as const;
/** What the picture is for. */
export type ShrinkKind = keyof typeof TRIES;
const SVG = 'image/svg+xml';

type Picture = ImageBitmap | HTMLImageElement;

function draw(picture: Picture, edge: number): HTMLCanvasElement {
  const longest = Math.max(picture.width, picture.height);
  // A drawing has no size of its own to lose, so a small one is drawn larger.
  const scale = picture instanceof HTMLImageElement ? edge / longest : Math.min(1, edge / longest);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));

// Safari cannot write WebP and answers with a PNG instead. A logo or a coach stays that way,
// for its clear parts; a photo becomes a JPEG, which is far smaller.
async function encode(
  canvas: HTMLCanvasElement,
  kind: ShrinkKind,
  quality: number,
): Promise<Blob | null> {
  const webp = await toBlob(canvas, 'image/webp', quality);
  const keep = kind !== 'background' || webp?.type === 'image/webp';
  return keep ? webp : toBlob(canvas, 'image/jpeg', quality);
}

/** An SVG is drawn as an image, where its scripts cannot run, and only the drawing is kept. */
async function openDrawing(file: File): Promise<HTMLImageElement> {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    if (image.width === 0 || image.height === 0) {
      throw new Error('the drawing has no size');
    }
    return image;
  } finally {
    URL.revokeObjectURL(address);
  }
}

const open = (file: File): Promise<Picture> =>
  file.type === SVG ? openDrawing(file) : createImageBitmap(file);

function base64Of(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('the picture could not be read'));
    reader.readAsDataURL(blob);
  });
}

/**
 * A chosen file as a picture small enough to send. Drawing it again also drops what a photo
 * carries unseen, such as where it was taken. Null when the file is not a picture.
 */
export async function shrink(file: File, kind: ShrinkKind): Promise<PictureBody | null> {
  try {
    const picture = await open(file);
    for (const { edge, quality } of TRIES[kind]) {
      const blob = await encode(draw(picture, edge), kind, quality);
      const type = PictureType.safeParse(blob?.type);
      if (blob && type.success && blob.size <= PICTURE_MAX_BYTES) {
        return { contentType: type.data, data: await base64Of(blob) };
      }
    }
    return null;
  } catch {
    return null;
  }
}
