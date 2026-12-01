import type { AdAsset, AdProject, AdVersion } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { falKey, runFalJob } from '@/lib/fal';
import { buildImageJob, canonicalImageModel, canonicalImageResolution, modelLabel, readImageUrl } from '@/lib/fal-models';
import { parseRenderAssetIds } from '@/lib/guard';
import { buildImagePrompt } from '@/lib/image-prompt';
import { isRecord } from '@/lib/json';
import { executeAdGeneratorImage, simImageConfigured } from '@/lib/sim-image';
import { logUsage, reportFalUsage } from '@/lib/usage';
import type { Layout } from '@/lib/platforms';

type AssetMeta = Pick<AdAsset, 'id' | 'kind' | 'mimeType' | 'name' | 'size'>;

const REF_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function clipNote(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 700) : '';
}

/** Brand files live in Postgres; Fal needs a public URL, so each is uploaded to Fal storage once per generation. */
async function uploadAssetToFal(assetId: string): Promise<string | null> {
  const key = falKey();
  if (key === '') return null;
  const asset = await prisma.adAsset.findUnique({ where: { id: assetId }, select: { data: true, mimeType: true, name: true } });
  if (!asset || !REF_MIMES.has(asset.mimeType)) return null;
  try {
    const init = await fetch('https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3', {
      method: 'POST',
      headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ file_name: asset.name, content_type: asset.mimeType }),
    });
    if (!init.ok) return null;
    const data = (await init.json()) as { upload_url?: string; file_url?: string };
    if (!data.upload_url || !data.file_url) return null;
    const put = await fetch(data.upload_url, { method: 'PUT', headers: { 'Content-Type': asset.mimeType }, body: new Uint8Array(asset.data) });
    return put.ok ? data.file_url : null;
  } catch {
    return null;
  }
}

/**
 * Resolves the user's "Use on ad" picks onto the project copies.
 * Picks may still point at profile asset ids; match those by kind+name+size.
 */
async function resolveRenderAssets(assets: AssetMeta[], renderAssetIds: string[]): Promise<AssetMeta[]> {
  if (renderAssetIds.length === 0) return assets;
  const idSet = new Set(renderAssetIds);
  const wanted = await prisma.adAsset.findMany({
    where: { id: { in: renderAssetIds } },
    select: { kind: true, name: true, size: true },
  });
  const fingerprints = new Set(wanted.map((row) => `${row.kind}|${row.name}|${row.size}`));
  const matched = assets.filter((a) => idSet.has(a.id) || fingerprints.has(`${a.kind}|${a.name}|${a.size}`));
  return matched.length > 0 ? matched : assets;
}

async function referenceUrls(
  assets: AssetMeta[],
  renderAssetIds: string[],
): Promise<{ urls: string[]; hasLogo: boolean; hasReferences: boolean; fontNames: string[] }> {
  const selected = await resolveRenderAssets(assets, renderAssetIds);
  // Logos are composited on the canvas with known bounds. Only reference creatives go to Fal,
  // so the model never paints a mark that later collides with headline / CTA.
  const logos = selected.filter((a) => a.kind === 'logos' && (REF_MIMES.has(a.mimeType) || a.mimeType === 'image/svg+xml'));
  const refs = selected.filter((a) => a.kind === 'refs' && REF_MIMES.has(a.mimeType)).slice(0, 3);
  const fontNames = selected
    .filter((a) => a.kind === 'fonts')
    .map((a) => a.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '))
    .slice(0, 4);
  const uploaded = await Promise.all(refs.map((a) => uploadAssetToFal(a.id)));
  const urls = uploaded.filter((u): u is string => typeof u === 'string');
  return {
    urls,
    hasLogo: logos.length > 0,
    hasReferences: urls.length > 0,
    fontNames,
  };
}

export interface GenerateImageResult {
  ok: boolean;
  imageUrl: string | null;
  prompt: string;
  error: string | null;
}

/** True when either Sim Ad Generator execute or Fal can create images. */
export function imageGenerationConfigured(): boolean {
  return simImageConfigured() || falKey() !== '';
}

export function imageGenerationConfigError(): string | null {
  if (imageGenerationConfigured()) return null;
  return 'Image generation is not configured. Set ARENA_AD_WORKFLOW_ID + API key, or FAL_KEY.';
}

/** Generates one image for a version. Prefers Sim workflow execute (By Workflow billing); Fal is fallback only. */
export async function generateVersionImage(opts: {
  project: AdProject & { assets: AssetMeta[] };
  version: Pick<AdVersion, 'id' | 'position' | 'layout' | 'size' | 'c1' | 'c2' | 'c3' | 'imageUrl'>;
  ownerEmail: string;
  editPrompt?: string;
  /** Photo tools send the full instruction. The prompt under the ad stays a small change. */
  directed?: boolean;
  referenceAssetId?: string | null;
  onThought?: (text: string) => void;
}): Promise<GenerateImageResult> {
  const { project, version } = opts;
  const note = opts.onThought ?? (() => undefined);
  const label = `Version ${String.fromCharCode(65 + version.position)}`;
  const model = canonicalImageModel(project.imageModel);
  const resolution = canonicalImageResolution(project.imageResolution);
  const change = opts.editPrompt?.trim() ?? '';
  if (change !== '') {
    if (!version.imageUrl || !/^https:\/\//i.test(version.imageUrl)) {
      return { ok: false, imageUrl: null, prompt: change, error: 'This version has no image to edit yet.' };
    }
    const prompt = opts.directed
      ? [
        'Edit the attached advertising image.',
        change,
        'Do not add any words, letters, captions, logos, or watermarks.',
      ].join('\n')
      : [
        'Edit the attached advertising image.',
        `Change only this: ${change}`,
        'Keep the same people, product, colours, and framing.',
        'Do not add any words, letters, captions, logos, or watermarks.',
      ].join('\n');
    note(`${label}: editing this image only with ${modelLabel(model)} at ${resolution}. ${change}`);
    await prisma.adVersion.update({
      where: { id: version.id },
      data: { imagePrevUrl: version.imageUrl },
    });

    if (simImageConfigured()) {
      const sim = await executeAdGeneratorImage({
        email: opts.ownerEmail,
        prompt: `${prompt}\n\nBase image URL (for reference): ${version.imageUrl}`,
        size: version.size,
        model,
        onThought: note,
      });
      const imageUrl = sim.ok ? sim.imageUrl : null;
      const error = sim.ok ? (imageUrl ? null : 'Sim returned no image.') : (sim.error ?? 'Image generation failed.');
      await prisma.adVersion.update({
        where: { id: version.id },
        data: {
          imageUrl: imageUrl ?? version.imageUrl,
          imagePrompt: prompt,
          imageModel: sim.endpointId ?? 'sim-ad-generator',
          imageError: error,
        },
      });
      if (imageUrl) {
        await logUsage({
          ownerEmail: opts.ownerEmail,
          projectId: project.id,
          kind: 'image',
          provider: 'sim',
          model,
          meta: {
            versionId: version.id,
            endpoint: sim.endpointId,
            requestId: sim.requestId,
            edit: true,
            resolution,
            via: 'sim-workflow',
          },
        });
      }
      return { ok: imageUrl !== null, imageUrl, prompt, error };
    }

    const refs = [version.imageUrl];
    if (opts.referenceAssetId) {
      const extra = await uploadAssetToFal(opts.referenceAssetId);
      if (extra) refs.push(extra);
    }
    const job = buildImageJob({ prompt, size: version.size, model, resolution, referenceImageUrls: refs });
    const run = await runFalJob(job.endpoint, job.input, 180000, (update) => {
      if (update.logs.length > 0) note(`${label}: ${update.logs.join(' ')}`);
      else if (update.status) note(`${label}: Fal is ${update.status.toLowerCase().replace(/_/g, ' ')}.`);
    });
    const imageUrl = run.ok ? readImageUrl(run.output) : null;
    const error = run.ok ? (imageUrl ? null : 'Fal returned no image.') : (run.error ?? 'Image generation failed.');
    await prisma.adVersion.update({
      where: { id: version.id },
      data: { imageUrl: imageUrl ?? version.imageUrl, imagePrompt: prompt, imageModel: job.endpoint, imageError: error },
    });
    if (imageUrl) {
      await logUsage({
        ownerEmail: opts.ownerEmail,
        projectId: project.id,
        kind: 'image',
        provider: 'fal',
        model,
        meta: { versionId: version.id, endpoint: job.endpoint, requestId: run.requestId, edit: true, resolution },
      });
      if (run.requestId) await reportFalUsage({ email: opts.ownerEmail, endpointId: run.endpointId, requestId: run.requestId });
    }
    return { ok: imageUrl !== null, imageUrl, prompt, error };
  }

  note(`${label}: checking the logo and reference files the user picked for this ad.`);
  const pickedIds = parseRenderAssetIds(project.renderAssetIds);
  const refs = await referenceUrls(project.assets, pickedIds);
  note(refs.urls.length > 0
    ? `${label}: ${refs.urls.length} brand file${refs.urls.length === 1 ? '' : 's'} uploaded for the model to see.`
    : `${label}: no logo or reference image on this ad, so the brief carries the look.`);
  const prompt = buildImagePrompt({
    description: project.description,
    sceneNote: project.sceneNote,
    goal: project.goal,
    brandName: project.brandName,
    product: project.product,
    platform: project.platform,
    format: project.format,
    audience: project.audience,
    tone: project.tone,
    visualStyle: project.visualStyle,
    avoid: project.avoid,
    c1: version.c1,
    c2: version.c2,
    c3: version.c3,
    layout: version.layout as Layout,
    hasLogo: refs.hasLogo,
    hasReferences: refs.hasReferences,
    fontNames: refs.fontNames,
    variant: version.position,
  });

  note(`${label}: sending this prompt to ${modelLabel(model)} at ${resolution}.\n${prompt}`);

  if (simImageConfigured()) {
    const sim = await executeAdGeneratorImage({
      email: opts.ownerEmail,
      prompt,
      size: version.size,
      model,
      onThought: note,
    });
    const imageUrl = sim.ok ? sim.imageUrl : null;
    const error = sim.ok ? (imageUrl ? null : 'Sim returned no image.') : (sim.error ?? 'Image generation failed.');
    note(imageUrl ? `${label}: the picture is ready (Sim).` : `${label}: the picture failed. ${error ?? ''}`);
    await prisma.adVersion.update({
      where: { id: version.id },
      data: {
        imageUrl,
        imagePrompt: prompt,
        imageModel: sim.endpointId ?? 'sim-ad-generator',
        imageError: error,
      },
    });
    if (imageUrl) {
      await logUsage({
        ownerEmail: opts.ownerEmail,
        projectId: project.id,
        kind: 'image',
        provider: 'sim',
        model,
        meta: {
          versionId: version.id,
          endpoint: sim.endpointId,
          requestId: sim.requestId,
          via: 'sim-workflow',
        },
      });
    }
    return { ok: imageUrl !== null, imageUrl, prompt, error };
  }

  const job = buildImageJob({ prompt, size: version.size, model, resolution, referenceImageUrls: refs.urls });
  const run = await runFalJob(job.endpoint, job.input, 180000, (update) => {
    if (update.logs.length > 0) note(`${label}: ${update.logs.join(' ')}`);
    else if (update.status) note(`${label}: Fal is ${update.status.toLowerCase().replace(/_/g, ' ')}.`);
  });
  const imageUrl = run.ok ? readImageUrl(run.output) : null;
  const error = run.ok ? (imageUrl ? null : 'Fal returned no image.') : (run.error ?? 'Image generation failed.');
  const described = run.ok && isRecord(run.output) ? clipNote(run.output.description) : '';
  if (described) note(`${label}: the model said — ${described}`);
  note(imageUrl ? `${label}: the picture is ready.` : `${label}: the picture failed. ${error ?? ''}`);

  await prisma.adVersion.update({
    where: { id: version.id },
    data: { imageUrl, imagePrompt: prompt, imageModel: job.endpoint, imageError: error },
  });

  if (imageUrl) {
    await logUsage({
      ownerEmail: opts.ownerEmail,
      projectId: project.id,
      kind: 'image',
      provider: 'fal',
      model,
      meta: { versionId: version.id, endpoint: job.endpoint, requestId: run.requestId },
    });
    if (run.requestId) {
      await reportFalUsage({ email: opts.ownerEmail, endpointId: run.endpointId, requestId: run.requestId });
    }
  }

  return { ok: imageUrl !== null, imageUrl, prompt, error };
}
