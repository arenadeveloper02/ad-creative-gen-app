import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

const RATES: Record<string, number> = {
  'studio:image': 0.04,
  'fal:image': 0.05,
  'fal:text': 0.01,
};

export function estimateUsd(provider: string, kind: string): number {
  return RATES[`${provider}:${kind}`] ?? 0.04;
}

export async function logUsage(opts: {
  ownerEmail: string;
  projectId?: string | null;
  kind: string;
  provider: string;
  model: string;
  estimatedUsd?: number;
  meta?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.usageEvent.create({
      data: {
        ownerEmail: opts.ownerEmail,
        projectId: opts.projectId ?? null,
        kind: opts.kind,
        provider: opts.provider,
        model: opts.model,
        estimatedUsd: opts.estimatedUsd ?? estimateUsd(opts.provider, opts.kind),
        meta: opts.meta ? (opts.meta as Prisma.InputJsonValue) : undefined,
      },
    });
  } catch (err) {
    console.error('[usage] failed to log', err instanceof Error ? err.message : err);
  }
}

/** Same Sim usage endpoint Video Gen uses for video — Ad Gen posts Fal image jobs here. */
const DEFAULT_ARENA_USAGE_URL = 'https://agent.thearena.ai/api/usage/ad-agent';

/**
 * Reports a finished Fal request to Sim so the real Fal price and the 1.5x
 * block cost are written to usage_log. Called on every new / regenerated image
 * (A/B, append more versions, refresh, edit). A missing key or a failed report
 * never fails the ad.
 *
 * Multi-version generates run Fal in parallel; Sim writes are serialized and
 * retried so one version's report cannot race another and drop credits.
 */
let reportQueue: Promise<void> = Promise.resolve();

export async function reportFalUsage(opts: { email: string; endpointId: string; requestId: string }): Promise<void> {
  const run = () => reportFalUsageOnce(opts);
  const queued = reportQueue.then(run, run);
  reportQueue = queued.then(
    () => undefined,
    () => undefined,
  );
  await queued;
}

async function reportFalUsageOnce(opts: { email: string; endpointId: string; requestId: string }): Promise<void> {
  const url = process.env.ARENA_USAGE_URL?.trim() || DEFAULT_ARENA_USAGE_URL;
  const apiKey =
    process.env.ARENA_USAGE_API_KEY?.trim() ||
    process.env.ARENA_ACCESS_CHECK_API_KEY?.trim() ||
    '';
  // From Vercel env — Sim also resolves these from the Ad Creative chat if omitted.
  const workspaceId = process.env.ARENA_AD_WORKSPACE_ID?.trim() || '';
  const workflowId = process.env.ARENA_AD_WORKFLOW_ID?.trim() || '';
  const email = opts.email.trim();
  const endpointId = opts.endpointId.trim();
  const requestId = opts.requestId.trim();
  if (!email || !endpointId || !requestId) {
    console.error('[usage] Arena report skipped: missing email, endpointId, or requestId', {
      email: Boolean(email),
      endpointId: Boolean(endpointId),
      requestId: Boolean(requestId),
    });
    return;
  }
  if (!apiKey) {
    console.error('[usage] Arena report skipped: ARENA_USAGE_API_KEY is missing');
    return;
  }

  const body = JSON.stringify({
    email,
    endpointId,
    requestId,
    ...(workspaceId ? { workspaceId } : {}),
    ...(workflowId ? { workflowId } : {}),
  });

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
        body,
        cache: 'no-store',
      });
      if (res.ok) {
        console.info('[usage] Arena report ok', { url, requestId, endpointId, attempt });
        return;
      }
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      console.error(`[usage] Arena report failed: HTTP ${res.status} (attempt ${attempt}/3)`, {
        url,
        requestId,
        endpointId,
        detail,
      });
      if (res.status === 401 || res.status === 404) return;
    } catch (err) {
      console.error(`[usage] Arena report failed (attempt ${attempt}/3)`, {
        url,
        requestId,
        error: err instanceof Error ? err.message : err,
      });
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
  }
}
