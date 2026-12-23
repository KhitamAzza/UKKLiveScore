import { ref, update } from 'firebase/database';
import { db } from './firebase';

const CHUNK_CHARS = 4_000_000;
export const MAX_RAW_MB = 25;

export async function uploadSlides(presenterId: string, file: File): Promise<void> {
  if (file.type !== 'application/pdf') {
    throw new Error('Only PDF files are allowed');
  }

  const sizeMB = file.size / (1024 * 1024);
  if (sizeMB > MAX_RAW_MB) {
    throw new Error(
      `PDF too large (${sizeMB.toFixed(1)} MB). Keep under ${MAX_RAW_MB} MB.`
    );
  }

  const base64 = await fileToBase64(file);
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += CHUNK_CHARS) {
    chunks.push(base64.slice(i, i + CHUNK_CHARS));
  }

  const roundedMB = Math.round(sizeMB * 10) / 10;
  const now = Date.now();

  // Clear previous chunks + legacy fields
  await update(ref(db), {
    [`slideFiles/${presenterId}`]: null,
    [`presenters/${presenterId}/slidesData`]: null,
    [`presenters/${presenterId}/slidesTotal`]: null,
    [`presenters/${presenterId}/hasSlides`]: null,
    [`presenters/${presenterId}/slidesSizeMB`]: null,
    [`presenters/${presenterId}/slidesChunkCount`]: null,
  });

  // Write chunks individually
  for (let i = 0; i < chunks.length; i++) {
    await update(ref(db), {
      [`slideFiles/${presenterId}/chunks/${i}`]: chunks[i],
    });
  }

  // Finalize metadata
  await update(ref(db), {
    [`slideFiles/${presenterId}/chunkCount`]: chunks.length,
    [`slideFiles/${presenterId}/sizeMB`]: roundedMB,
    [`slideFiles/${presenterId}/updatedAt`]: now,
    [`presenters/${presenterId}/hasSlides`]: true,
    [`presenters/${presenterId}/slidesSizeMB`]: roundedMB,
    [`presenters/${presenterId}/slidesChunkCount`]: chunks.length,
    [`roster/${presenterId}/hasSlides`]: true,
    [`roster/${presenterId}/slidesSizeMB`]: roundedMB,
    [`roster/${presenterId}/slidesUploadedAt`]: now,
  });
}

export async function deleteSlides(presenterId: string) {
  await update(ref(db), {
    [`slideFiles/${presenterId}`]: null,
    [`presenters/${presenterId}/slidesData`]: null,
    [`presenters/${presenterId}/slidesTotal`]: null,
    [`presenters/${presenterId}/hasSlides`]: null,
    [`presenters/${presenterId}/slidesSizeMB`]: null,
    [`presenters/${presenterId}/slidesChunkCount`]: null,
    [`roster/${presenterId}/hasSlides`]: null,
    [`roster/${presenterId}/slidesSizeMB`]: null,
    [`roster/${presenterId}/slidesUploadedAt`]: null,
  });
}

export function slidesSizeMB(base64: string): number {
  return Math.round((base64.length * 0.75) / (1024 * 1024) * 10) / 10;
}

export function getPresenterSlidesMB(p: {
  slidesSizeMB?: number;
  slidesData?: string;
}): number {
  if (typeof p.slidesSizeMB === 'number') return p.slidesSizeMB;
  if (p.slidesData) return slidesSizeMB(p.slidesData);
  return 0;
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