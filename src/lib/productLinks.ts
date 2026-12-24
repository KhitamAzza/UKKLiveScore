export type ProductKind = 'youtube' | 'image' | 'video' | 'iframe' | 'link';

export interface ProductItem {
  raw: string;
  kind: ProductKind;
  embedUrl: string;
}

const IMAGE_RE = /\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?$/i;
const VIDEO_RE = /\.(mp4|webm|ogg|mov)(\?.*)?$/i;

export function parseProductLinks(input?: string): ProductItem[] {
  if (!input) return [];
  const rawUrls = input
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return rawUrls.map(classifyUrl);
}

function classifyUrl(raw: string): ProductItem {
  // YouTube
  const yt = raw.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (yt) {
    return {
      raw,
      kind: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${yt[1]}`,
    };
  }

  // Google Drive
  const drive = raw.match(
    /drive\.google\.com\/(?:file\/d\/([^/]+)\/view|open\?id=([^&]+))/
  );
  if (drive) {
    const id = drive[1] ?? drive[2];
    return {
      raw,
      kind: 'iframe',
      embedUrl: `https://drive.google.com/file/d/${id}/preview`,
    };
  }

  // Canva
  if (/canva\.com\/design\//i.test(raw)) {
    const sep = raw.includes('?') ? '&' : '?';
    return {
      raw,
      kind: 'iframe',
      embedUrl: raw.includes('embed') ? raw : `${raw}${sep}embed`,
    };
  }

  // Image (extension OR Google gstatic images OR query hints)
  const isImage =
    IMAGE_RE.test(raw) ||
    raw.startsWith('data:image/') ||
    /gstatic\.com\/images/i.test(raw) ||
    /[?&](format|fm)=(jpe?g|png|webp|gif)/i.test(raw);

  if (isImage) {
    return { raw, kind: 'image', embedUrl: raw };
  }

  // Direct video
  if (VIDEO_RE.test(raw)) {
    return { raw, kind: 'video', embedUrl: raw };
  }

  return { raw, kind: 'link', embedUrl: raw };
}