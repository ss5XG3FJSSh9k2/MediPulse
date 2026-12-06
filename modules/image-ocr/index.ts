import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';

export type ImageOcrLine = {
  text: string;
  top: number;
  left: number;
  width: number;
  height: number;
};

export type ImageOcrResult = {
  text: string;
  width: number;
  height: number;
  ms: number;
  lines: ImageOcrLine[];
};

const NativeImageOcr =
  Platform.OS === 'android'
    ? requireNativeModule<{
        readImage(path: string): Promise<ImageOcrResult>;
      }>('ImageOcr')
    : null;

export async function readImage(path: string): Promise<ImageOcrResult> {
  if (Platform.OS !== 'android' || !NativeImageOcr) {
    throw new Error('Not supported');
  }
  return NativeImageOcr.readImage(path);
}
