/**
 * Backend base URLs — set in `.env` (single switch file).
 * Browser still calls `/api/backend`; Next BFF uses these to reach Django.
 */

const api = process.env.NEXT_PUBLIC_API_URL;
const ws = process.env.NEXT_PUBLIC_WS_URL;

if (!api || !ws) {
  throw new Error(
    'Missing NEXT_PUBLIC_API_URL / NEXT_PUBLIC_WS_URL. Set them in Frontend/kaku_frontend/.env'
  );
}

export const API_BASE_URL = api;
export const WS_BASE_URL = ws;
