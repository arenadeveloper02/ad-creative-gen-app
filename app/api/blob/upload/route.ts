import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextResponse } from 'next/server';
import { currentOwnerEmail } from '@/lib/arena-email';
import {
  GUIDELINE_BLOB_CONTENT_TYPES,
  GUIDELINE_BLOB_MAX_BYTES,
  guidelinesBlobOwnerPrefix,
} from '@/lib/blob-guidelines';

export const dynamic = 'force-dynamic';

/**
 * Issues short-lived client tokens so the browser can PUT large brand
 * guidelines straight into private Vercel Blob (bypasses the 4.5 MB body cap).
 */
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as HandleUploadBody;
  const email = await currentOwnerEmail();
  const ownerPrefix = guidelinesBlobOwnerPrefix(email);

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(`${ownerPrefix}/`) || pathname.includes('..')) {
          throw new Error('Invalid upload path.');
        }
        return {
          access: 'private',
          allowedContentTypes: [...GUIDELINE_BLOB_CONTENT_TYPES],
          maximumSizeInBytes: GUIDELINE_BLOB_MAX_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ ownerEmail: email }),
        };
      },
      // Client calls /api/upload/guidelines-from-blob after upload; keep this a no-op
      // so serverless does not depend on the completion webhook firing.
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(jsonResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not start the upload.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
