/** Next.js image loader: resize Cloudinary assets at the CDN; pass other URLs through. */
export default function cloudinaryLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  const q = quality ?? 75;
  // Cap retina srcset requests. Uncapped 3840px Cloudinary transforms were
  // leaving product thumbnails blank while the originals downloaded.
  const w = Math.min(Math.max(width || 640, 16), 1920);

  if (src.includes('res.cloudinary.com/') && src.includes('/upload/')) {
    if (/\/upload\/(?:[^/]+,)*w_\d+/.test(src) || src.includes('/upload/f_auto')) {
      return src;
    }
    return src.replace('/upload/', `/upload/f_auto,q_${q},w_${w},c_limit/`);
  }

  if (src.startsWith('data:') || src.startsWith('blob:')) {
    return src;
  }

  // Next requires custom loaders to include width in the returned URL.
  const join = src.includes('?') ? '&' : '?';
  return `${src}${join}w=${w}&q=${q}`;
}
