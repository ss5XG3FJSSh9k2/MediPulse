import { readImage as nativeReadImage, type ImageOcrLine, type ImageOcrResult } from '../../modules/image-ocr';

export type { ImageOcrLine, ImageOcrResult };

export async function readImage(path: string): Promise<ImageOcrResult> {
  return nativeReadImage(path);
}
