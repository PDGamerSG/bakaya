/** Largest voice note we download: about two minutes of Opus audio. */
export const MAX_MEDIA_BYTES = 2_000_000;
const GRAPH = "https://graph.facebook.com/v27.0";

/**
 * Downloads a received WhatsApp media file. GET /{media-id} returns a
 * short-lived URL, which is fetched with the same bearer token. Null when no
 * token is set, the file is too large, or Meta refuses. Pure apart from the
 * fetcher, so it is unit-tested without the network.
 */
export async function downloadWhatsappMedia(mediaId: string, tokenValue: string | undefined, fetcher: typeof fetch = fetch): Promise<Blob | null> {
  if (!tokenValue || !/^[A-Za-z0-9_-]{1,64}$/.test(mediaId)) return null;
  const auth = { Authorization: `Bearer ${tokenValue}` };
  const meta = await fetcher(`${GRAPH}/${mediaId}`, { headers: auth, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!meta?.ok) return null;
  const info = (await meta.json().catch(() => ({}))) as { url?: string; mime_type?: string; file_size?: number };
  if (!info.url || !info.url.startsWith("https://") || Number(info.file_size ?? 0) > MAX_MEDIA_BYTES) return null;
  const file = await fetcher(info.url, { headers: auth, signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (!file?.ok) return null;
  const bytes = await file.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_MEDIA_BYTES) return null;
  return new Blob([bytes], { type: (info.mime_type ?? "audio/ogg").split(";")[0] });
}
