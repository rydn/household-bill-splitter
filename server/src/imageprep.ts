import sharp from "sharp";

export interface PreparedImage {
  buffer: Buffer;
  mimeType: string;
}

/** Longest edge (px) the enhanced image is capped at before OCR. */
const MAX_EDGE = 2000;

/**
 * Enhance a till-slip photo to make the printed text clearer for OCR:
 *  - auto-orient from EXIF,
 *  - downscale very large images,
 *  - grayscale + contrast-normalize + gentle sharpen.
 *
 * Best-effort: on any failure the original buffer is returned unchanged so a
 * problematic image never blocks analysis.
 */
export async function enhanceForOcr(
  input: Buffer,
  mimeType: string
): Promise<PreparedImage> {
  try {
    const buffer = await sharp(input)
      .rotate() // apply EXIF orientation
      .resize({
        width: MAX_EDGE,
        height: MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .grayscale()
      .normalize() // stretch contrast across the full range
      .sharpen()
      .jpeg({ quality: 90 })
      .toBuffer();

    return { buffer, mimeType: "image/jpeg" };
  } catch (err) {
    const reason = err instanceof Error ? err.message : "unknown error";
    console.warn(`[imageprep] enhancement failed, using original: ${reason}`);
    return { buffer: input, mimeType };
  }
}
