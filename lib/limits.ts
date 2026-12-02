export const MAX_TEXT = 4000;
export const MAX_SHORT = 200;
export const MAX_NAME = 120;
export const MAX_URL = 500;
export const MAX_FILES = 20;
/** Max bytes stored for one extracted logo/font/ref (and small direct uploads). */
export const MAX_BYTES = 8 * 1024 * 1024;
/**
 * Vercel serverless rejects request bodies around 4.5 MB with HTTP 413 before
 * our route runs. Keep direct multipart uploads under this.
 */
export const MAX_DIRECT_UPLOAD_BYTES = 3.5 * 1024 * 1024;
/**
 * Large brand PDFs / decks go to private Vercel Blob from the browser, then
 * the server extracts logos/fonts/creatives. Cap is 100 MB.
 */
export const MAX_GUIDELINE_BYTES = 100 * 1024 * 1024;
export const MAX_VERSIONS = 8;
