/** First letters of the first and last name parts, e.g. "Demo Admin" → "DA". */
export function getInitials(name?: string | null): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function isUploadedAvatar(src?: string | null): src is string {
  const value = (src || '').trim();
  if (!value) return false;
  return !value.includes('i.pravatar.cc');
}
