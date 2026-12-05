/**
 * Workspace avatar image helpers.
 *
 * The avatar is stored on the workspace document as a small square data URL
 * (`logoImage`). Only raster formats are allowed (no SVG, so no script can be
 * embedded), and the size is capped so the workspace document stays small.
 * Firestore rules enforce the same limits (see `isValidWorkspace`).
 */

/** Pixel size of the stored square avatar. */
export const WORKSPACE_AVATAR_SIZE = 128;
/** Maximum length of the stored data URL, in characters (mirrors firestore.rules). */
export const WORKSPACE_AVATAR_MAX_CHARS = 60000;
/** Largest source file accepted before resizing. */
export const WORKSPACE_AVATAR_MAX_SOURCE_BYTES = 8 * 1024 * 1024;
export const WORKSPACE_AVATAR_ACCEPT = 'image/png,image/jpeg,image/webp';

const DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function isValidWorkspaceLogoImage(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= WORKSPACE_AVATAR_MAX_CHARS &&
    DATA_URL_PATTERN.test(value)
  );
}

export class WorkspaceAvatarError extends Error {}

export function validateWorkspaceAvatarSource(file: { type: string; size: number }): void {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new WorkspaceAvatarError('Choose a PNG, JPEG or WebP image.');
  }
  if (file.size > WORKSPACE_AVATAR_MAX_SOURCE_BYTES) {
    throw new WorkspaceAvatarError('The image is too large. Choose one under 8 MB.');
  }
}

/** Centre square crop of a `width` x `height` source. */
export function computeCenterSquareCrop(width: number, height: number) {
  const side = Math.min(width, height);
  return { sx: (width - side) / 2, sy: (height - side) / 2, side };
}

/**
 * Browser only: crops the image to a centred square, resizes it to
 * WORKSPACE_AVATAR_SIZE and encodes it as a compact data URL.
 */
export async function createWorkspaceAvatarDataUrl(file: File): Promise<string> {
  validateWorkspaceAvatarSource(file);
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new WorkspaceAvatarError('This image could not be read. Try another file.');
  });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = WORKSPACE_AVATAR_SIZE;
    canvas.height = WORKSPACE_AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new WorkspaceAvatarError('This browser cannot resize images.');
    const { sx, sy, side } = computeCenterSquareCrop(bitmap.width, bitmap.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, WORKSPACE_AVATAR_SIZE, WORKSPACE_AVATAR_SIZE);
    for (const [type, quality] of [
      ['image/webp', 0.9],
      ['image/png', undefined],
      ['image/jpeg', 0.85],
      ['image/jpeg', 0.7],
    ] as const) {
      const url = canvas.toDataURL(type, quality);
      if (isValidWorkspaceLogoImage(url)) return url;
    }
    throw new WorkspaceAvatarError('The image could not be made small enough. Try a simpler one.');
  } finally {
    bitmap.close();
  }
}
