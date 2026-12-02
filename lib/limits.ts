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
 * Large brand PDFs / decks are read on the user's device; only extracted
 * logos/fonts/creatives are posted to the server.
 */
export const MAX_GUIDELINE_BYTES = 100 * 1024 * 1024;
export const MAX_VERSIONS = 8;
