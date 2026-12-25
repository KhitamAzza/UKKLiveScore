export type ProductKind = 'youtube' | 'image' | 'video' | 'iframe' | 'link';

export interface ProductItem {
  raw: string;
  kind: ProductKind;
  embedUrl: string;
  /** false = do NOT put this in an iframe; show "Open in new tab" fallback instead */
  embeddable: boolean;
}

const IMAGE_RE = /\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?$/i;
const VIDEO_RE = /\.(mp4|webm|ogg|mov)(\?.*)?$/i;

export function parseProductLinks(input?: string): ProductItem[] {
  if (!input) return [];
  return input
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(classifyProductUrl);
}

export function classifyProductUrl(raw: string): ProductItem {
  // YouTube
  const yt = raw.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (yt) {
    return {
      raw,
      kind: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${yt[1]}`,
      embeddable: true,
    };
  }

  // Google Slides
  const slides = raw.match(/docs\.google\.com\/presentation\/d\/([^/]+)/i);
  if (slides) {
    return {
      raw,
      kind: 'iframe',
      embedUrl: `https://docs.google.com/presentation/d/${slides[1]}/embed?start=false&loop=false&delayms=3000`,
      embeddable: true,
    };
  }

  // Google Drive — files can be embedded, folders cannot
  if (/drive\.google\.com\/drive\/folders\//i.test(raw)) {
    return { raw, kind: 'link', embedUrl: raw, embeddable: false };
  }
  const drive = raw.match(
    /drive\.google\.com\/(?:file\/d\/([^/]+)|open\?id=([^&]+))/i
  );
  if (drive) {
    const id = drive[1] ?? drive[2];
    return {
      raw,
      kind: 'iframe',
      embedUrl: `https://drive.google.com/file/d/${id}/preview`,
      embeddable: true,
    };
  }

  // Canva — only /design/{id} links can be embedded.
  // Any Canva link (including the homepage) that isn't a design link → fallback.
  if (/(?:^|\/\/)(?:[a-z0-9-]+\.)?canva\.(?:com|link)/i.test(raw)) {
    // Public links look like /design/{id}/{shareToken}/view and need the token
    const design = raw.match(
      /canva\.com\/design\/([a-zA-Z0-9_-]+)(?:\/(?!(?:view|watch|edit)(?:[/?#]|$))([a-zA-Z0-9_-]+))?(?:\/(view|watch|edit))?/i
    );
    if (!design) {
      // e.g. https://www.canva.com/  or canva.link short links
      return { raw, kind: 'link', embedUrl: raw, embeddable: false };
    }
    const [, id, token, action] = design;
    const path = token ? `${id}/${token}` : id;
    const mode = action?.toLowerCase() === 'watch' ? 'watch' : 'view';
    return {
      raw,
      kind: 'iframe',
      embedUrl: `https://www.canva.com/design/${path}/${mode}?embed`,
      embeddable: true,
    };
  }

  // Images (extension OR Google gstatic OR query hint)
  const isImage =
    IMAGE_RE.test(raw) ||
    raw.startsWith('data:image/') ||
    /gstatic\.com\/images/i.test(raw) ||
    /[?&](format|fm)=(jpe?g|png|webp|gif)/i.test(raw);
  if (isImage) {
    return { raw, kind: 'image', embedUrl: raw, embeddable: true };
  }

  // Direct video
  if (VIDEO_RE.test(raw)) {
    return { raw, kind: 'video', embedUrl: raw, embeddable: true };
  }

  // Unknown — try iframe but always offer Open in new tab in UI
  return { raw, kind: 'link', embedUrl: raw, embeddable: true };
}