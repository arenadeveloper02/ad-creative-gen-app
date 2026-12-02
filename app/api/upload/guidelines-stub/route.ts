import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { currentOwnerEmail } from '@/lib/arena-email';
import { cleanFileName, isId } from '@/lib/guard';
import { MAX_FILES, MAX_GUIDELINE_BYTES, MAX_NAME } from '@/lib/limits';
import { mimeAllowed } from '@/lib/platforms';

export const dynamic = 'force-dynamic';

/**
 * Creates a guidelines asset without the original large file bytes.
 * Used when the PDF/DOCX is too big for Vercel's request body — the browser
 * extracts logos/fonts locally and uploads those separately.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const email = await currentOwnerEmail();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 });

  const name = typeof body.name === 'string' ? cleanFileName(body.name).slice(0, MAX_NAME) : '';
  const mimeType = typeof body.mimeType === 'string' && body.mimeType.trim() !== ''
    ? body.mimeType.trim()
    : 'application/pdf';
  const byteSize = typeof body.byteSize === 'number' ? body.byteSize : Number(body.byteSize);
  if (!name) return NextResponse.json({ error: 'File name is required.' }, { status: 400 });
  if (!Number.isFinite(byteSize) || byteSize <= 0 || byteSize > MAX_GUIDELINE_BYTES) {
    return NextResponse.json({ error: 'Brand guidelines must be under 100 MB.' }, { status: 400 });
  }
  if (!mimeAllowed('guidelines', mimeType) && mimeType !== 'application/zip') {
    return NextResponse.json({ error: 'That file type is not allowed here.' }, { status: 400 });
  }

  const owned = await prisma.adAsset.count({ where: { ownerEmail: email, projectId: null, profileId: null } });
  if (owned >= MAX_FILES) return NextResponse.json({ error: 'Too many unassigned files.' }, { status: 400 });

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

  const note = [
    `Brand guidelines processed on the user's device.`,
    `Original file: ${name}`,
    `Original size: ${Math.round(byteSize / (1024 * 1024) * 10) / 10} MB`,
    `The full document was not stored because it exceeds the upload limit; embedded logos, fonts and creatives were saved separately.`,
  ].join('\n');
  const data = Buffer.from(note, 'utf8');

  const asset = await prisma.adAsset.create({
    data: {
      ownerEmail: email,
      kind: 'guidelines',
      name,
      mimeType: 'text/plain',
      size: byteSize,
      data,
      ...link,
    },
    select: { id: true, kind: true, name: true, mimeType: true, size: true },
  });

  return NextResponse.json({ ...asset, extracted: [] as unknown[] });
}
