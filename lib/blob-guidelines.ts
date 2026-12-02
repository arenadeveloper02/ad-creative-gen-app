import { cleanFileName } from '@/lib/guard';
import { MAX_GUIDELINE_BYTES, MAX_NAME } from '@/lib/limits';

/** Folder prefix per owner so process routes can reject foreign blobs. */
export function guidelinesBlobOwnerPrefix(ownerEmail: string): string {
  const safe = ownerEmail.trim().toLowerCase().replace(/[^a-z0-9._@-]+/g, '_').slice(0, 80);
  return `guidelines/${safe || 'unknown'}`;
}

export function guidelinesBlobPathname(ownerEmail: string, fileName: string): string {
  const base = cleanFileName(fileName).slice(0, MAX_NAME) || 'brand-guidelines.pdf';
  return `${guidelinesBlobOwnerPrefix(ownerEmail)}/${Date.now()}-${base}`;
}

export function isOwnedGuidelinesBlobPath(ownerEmail: string, pathname: string): boolean {
  const prefix = `${guidelinesBlobOwnerPrefix(ownerEmail)}/`;
  return pathname.startsWith(prefix) && !pathname.includes('..');
}

export const GUIDELINE_BLOB_CONTENT_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
  // Browsers sometimes send empty/octet-stream for PDFs.
  'application/octet-stream',
] as const;

export const GUIDELINE_BLOB_MAX_BYTES = MAX_GUIDELINE_BYTES;

export async function readStreamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const res = new Response(stream);
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

export function isVercelBlobUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.endsWith('.blob.vercel-storage.com') || host === 'blob.vercel-storage.com';
  } catch {
    return false;
  }
}
