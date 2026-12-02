import { del, get } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { currentOwnerEmail } from '@/lib/arena-email';
import {
  isOwnedGuidelinesBlobPath,
  isVercelBlobUrl,
  readStreamToBuffer,
} from '@/lib/blob-guidelines';
import { extractFromGuidelines } from '@/lib/extract-guidelines';
import { cleanFileName, isId, svgIsUnsafe } from '@/lib/guard';
import { MAX_DIRECT_UPLOAD_BYTES, MAX_FILES, MAX_GUIDELINE_BYTES, MAX_NAME } from '@/lib/limits';
import { mimeAllowed } from '@/lib/platforms';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

type CreatedAsset = { id: string; kind: string; name: string; mimeType: string; size: number };

/**
 * After the browser uploads a large guidelines file to private Blob, download
 * it here, extract logos/fonts/creatives into Postgres, then delete the blob.
 * The UI never parses the PDF on the main thread.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const email = await currentOwnerEmail();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 });

  const url = typeof body.url === 'string' ? body.url.trim() : '';
  const pathname = typeof body.pathname === 'string' ? body.pathname.trim() : '';
  const name = typeof body.name === 'string' ? cleanFileName(body.name).slice(0, MAX_NAME) : '';
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.trim() !== ''
      ? body.mimeType.trim()
      : 'application/pdf';
  const byteSize = typeof body.byteSize === 'number' ? body.byteSize : Number(body.byteSize);

  if (!url || !pathname || !name) {
    return NextResponse.json({ error: 'url, pathname, and name are required.' }, { status: 400 });
  }
  if (!isVercelBlobUrl(url) || !isOwnedGuidelinesBlobPath(email, pathname)) {
    return NextResponse.json({ error: 'That upload is not valid for this account.' }, { status: 403 });
  }
  if (!Number.isFinite(byteSize) || byteSize <= 0 || byteSize > MAX_GUIDELINE_BYTES) {
    return NextResponse.json({ error: 'Brand guidelines must be under 100 MB.' }, { status: 400 });
  }

  let link: { projectId?: string; profileId?: string } = {};
  const projectId = body.projectId;
  const profileId = body.profileId;
  if (typeof projectId === 'string' && projectId !== '') {
    if (!isId(projectId)) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    const project = await prisma.adProject.findFirst({ where: { id: projectId, ownerEmail: email }, select: { id: true } });
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    link = { projectId };
  } else if (typeof profileId === 'string' && profileId !== '') {
    if (!isId(profileId)) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });
    const profile = await prisma.brandProfile.findFirst({ where: { id: profileId, ownerEmail: email }, select: { id: true } });
    if (!profile) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });
    link = { profileId };
  }

  const owned = await prisma.adAsset.count({ where: { ownerEmail: email, projectId: null, profileId: null } });
  if (owned >= MAX_FILES) return NextResponse.json({ error: 'Too many unassigned files.' }, { status: 400 });

  let bytes: Buffer;
  try {
    const result = await get(url, { access: 'private', useCache: false });
    if (!result?.stream) {
      return NextResponse.json({ error: 'Could not download the uploaded guidelines.' }, { status: 404 });
    }
    bytes = await readStreamToBuffer(result.stream);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'download failed';
    return NextResponse.json({ error: `Could not read the uploaded file. ${message}`.slice(0, 280) }, { status: 502 });
  }

  if (bytes.length <= 0 || bytes.length > MAX_GUIDELINE_BYTES) {
    await del(url).catch(() => undefined);
    return NextResponse.json({ error: 'Brand guidelines must be under 100 MB.' }, { status: 400 });
  }

  const note = [
    `Brand guidelines processed via Vercel Blob.`,
    `Original file: ${name}`,
    `Original size: ${Math.round(byteSize / (1024 * 1024) * 10) / 10} MB`,
    `The full document was not kept in the database; embedded logos, fonts and creatives were saved separately.`,
  ].join('\n');

  const stub = await prisma.adAsset.create({
    data: {
      ownerEmail: email,
      kind: 'guidelines',
      name,
      mimeType: 'text/plain',
      size: byteSize,
      data: Buffer.from(note, 'utf8'),
      ...link,
    },
    select: { id: true, kind: true, name: true, mimeType: true, size: true },
  });

  const extracted: CreatedAsset[] = [];
  try {
    const parts = await extractFromGuidelines(name, mimeType, bytes);
    for (const part of parts) {
      if (part.data.byteLength > MAX_DIRECT_UPLOAD_BYTES) continue;
      if (part.mimeType === 'image/svg+xml' && svgIsUnsafe(Buffer.from(part.data))) continue;
      if (!mimeAllowed(part.kind, part.mimeType)) continue;
      const created = await prisma.adAsset.create({
        data: {
          ownerEmail: email,
          kind: part.kind,
          name: part.name.slice(0, 180),
          mimeType: part.mimeType,
          size: part.data.byteLength,
          data: Buffer.from(part.data),
          ...link,
        },
        select: { id: true, kind: true, name: true, mimeType: true, size: true },
      });
      extracted.push(created);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'extract failed';
    await del(url).catch(() => undefined);
    return NextResponse.json(
      { error: `Guidelines uploaded, but extraction failed. ${message}`.slice(0, 280), ...stub, extracted },
      { status: 500 },
    );
  }

  await del(url).catch(() => undefined);
  return NextResponse.json({ ...stub, extracted });
}
