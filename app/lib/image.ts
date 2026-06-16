import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { PickedImage } from "./api";

/** Longest edge (px) we resize a slip to before upload. Big enough for OCR,
 * small enough to keep uploads fast. */
const MAX_EDGE = 1600;

/**
 * Normalize a captured/picked slip image for upload:
 *  - resize so the longest edge is at most MAX_EDGE (keeps aspect ratio),
 *  - re-encode as JPEG with mild compression.
 *
 * Cropping to just the slip is done in the picker's edit step
 * (`allowsEditing`); finer clarity enhancement happens server-side.
 * Falls back to the original uri if manipulation fails.
 */
export async function processSlipImage(
  uri: string,
  width?: number,
  height?: number
): Promise<PickedImage> {
  try {
    const context = ImageManipulator.manipulate(uri);

    // Only downscale; never upscale a small capture.
    const longest = Math.max(width ?? 0, height ?? 0);
    if (longest > MAX_EDGE && width && height) {
      if (width >= height) context.resize({ width: MAX_EDGE });
      else context.resize({ height: MAX_EDGE });
    }

    const ref = await context.renderAsync();
    const result = await ref.saveAsync({
      compress: 0.8,
      format: SaveFormat.JPEG,
    });

    return { uri: result.uri, mimeType: "image/jpeg", fileName: "slip.jpg" };
  } catch {
    return { uri, mimeType: "image/jpeg", fileName: "slip.jpg" };
  }
}
