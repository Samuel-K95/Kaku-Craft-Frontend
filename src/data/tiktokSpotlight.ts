export type TikTokSpotlightClip = {
  id: string;
  title: string;
  href: string;
};

export const TIKTOK_PROFILE_URL =
  'https://www.tiktok.com/@kakucraft621?is_from_webapp=1&sender_device=pc';

/** Curated clips for the homepage spotlight (keep short — 3–4). */
export const TIKTOK_SPOTLIGHT_CLIPS: TikTokSpotlightClip[] = [
  {
    id: '7710574396401896724',
    title: 'Fresh from the hook',
    href: 'https://www.tiktok.com/@kakucraft621/video/7710574396401896724',
  },
  {
    id: '7707986730363768085',
    title: 'Stitch in motion',
    href: 'https://www.tiktok.com/@kakucraft621/video/7707986730363768085',
  },
  {
    id: '7706860640136187142',
    title: 'Wear the craft',
    href: 'https://www.tiktok.com/@kakucraft621/video/7706860640136187142',
  },
  {
    id: '7706173079214361876',
    title: 'Atelier close-up',
    href: 'https://www.tiktok.com/@kakucraft621/video/7706173079214361876',
  },
];

/** Pull a numeric video id from common TikTok URL shapes; null for short links / profiles. */
export function parseTikTokVideoId(url: string): string | null {
  const raw = (url || '').trim();
  if (!raw) return null;
  const fromPath = raw.match(/\/video\/(\d+)/);
  if (fromPath?.[1]) return fromPath[1];
  const fromQuery = raw.match(/[?&](?:item_id|id)=(\d+)/i);
  if (fromQuery?.[1]) return fromQuery[1];
  if (/^\d{10,}$/.test(raw)) return raw;
  return null;
}

/** Official TikTok player (not legacy embed/v2 — that often only shows “Watch on TikTok”). */
export function tiktokEmbedSrc(
  videoId: string,
  opts?: { autoplay?: boolean }
): string {
  const params = new URLSearchParams({
    // Browsers block audible autoplay; force_muted makes autoplay reliable.
    autoplay: opts?.autoplay === false ? '0' : '1',
    loop: '1',
    force_muted: '1',
    music_info: '0',
    description: '0',
    rel: '0',
  });
  return `https://www.tiktok.com/player/v1/${videoId}?${params.toString()}`;
}
