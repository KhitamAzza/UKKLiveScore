import { ref, update } from 'firebase/database';
import { db } from './firebase';

export const MAX_RAW_MB = 10;

export async function uploadSlides(presenterId: string, file: File): Promise<void> {
  if (file.type !== 'application/pdf') {
    throw new Error('Only PDF files are allowed');
  }

  const sizeMB = file.size / (1024 * 1024);
  if (sizeMB > MAX_RAW_MB) {
    throw new Error(
      `PDF too large (${sizeMB.toFixed(1)} MB). Keep under ${MAX_RAW_MB} MB — compress it first.`
    );
  }

  const base64 = await fileToBase64(file);
  const roundedMB = Math.round(sizeMB * 10) / 10;

  await update(ref(db), {
    [`presenters/${presenterId}/slidesData`]: base64,
    [`presenters/${presenterId}/slidesTotal`]: null,
    [`roster/${presenterId}/hasSlides`]: true,
    [`roster/${presenterId}/slidesSizeMB`]: roundedMB,
    [`roster/${presenterId}/slidesUploadedAt`]: Date.now(),
  });
}

export async function deleteSlides(presenterId: string) {
  await update(ref(db), {
    [`presenters/${presenterId}/slidesData`]: null,
    [`presenters/${presenterId}/slidesTotal`]: null,
    [`roster/${presenterId}/hasSlides`]: null,
    [`roster/${presenterId}/slidesSizeMB`]: null,
    [`roster/${presenterId}/slidesUploadedAt`]: null,
  });
}

export function slidesSizeMB(base64: string): number {
  return Math.round((base64.length * 0.75) / (1024 * 1024) * 10) / 10;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}