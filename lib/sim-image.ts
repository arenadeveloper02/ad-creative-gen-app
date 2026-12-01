import { isRecord } from '@/lib/json';
import { ratioForSize } from '@/lib/fal-models';

const SIM_BASE_URL =
  process.env.ARENA_SIM_BASE_URL?.trim() || 'https://agent.thearena.ai';
const SIM_API_KEY =
  process.env.ARENA_REQUEST_ACCESS_API_KEY?.trim() ||
  process.env.ARENA_USAGE_API_KEY?.trim() ||
  '';
const AD_WORKFLOW_ID = process.env.ARENA_AD_WORKFLOW_ID?.trim() || '';

export function simImageConfigured(): boolean {
  return AD_WORKFLOW_ID !== '' && SIM_API_KEY !== '';
}

export interface SimImageResult {
  ok: boolean;
  imageUrl: string | null;
  requestId: string | null;
  endpointId: string | null;
  error: string | null;
}

/**
 * Runs the deployed Ad Generator Sim workflow once.
 * Start inputs: email, prompt, size (ratio), model.
 * Response shape: { imageUrl, requestId, endpointId }.
 * One call = one Arena Usage → By Workflow run.
 */
export async function executeAdGeneratorImage(opts: {
  email: string;
  prompt: string;
  size: string;
  model?: string;
  onThought?: (text: string) => void;
}): Promise<SimImageResult> {
  const note = opts.onThought ?? (() => undefined);
  if (!simImageConfigured()) {
    return { ok: false, imageUrl: null, requestId: null, endpointId: null, error: 'Sim image workflow is not configured.' };
  }

  const email = opts.email.trim().toLowerCase();
  const prompt = opts.prompt.trim();
  if (!email.includes('@') || prompt === '') {
    return { ok: false, imageUrl: null, requestId: null, endpointId: null, error: 'email and prompt are required for Sim image generation.' };
  }

  const size = ratioForSize(opts.size);
  const model = opts.model?.trim() || undefined;
  const url = `${SIM_BASE_URL}/api/v2/workflows/${AD_WORKFLOW_ID}/execute`;
  note(`Calling Sim Ad Generator (${size}${model ? `, ${model}` : ''}).`);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 240000);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': SIM_API_KEY,
        'X-Sim-Email': email,
      },
      body: JSON.stringify({
        input: {
          email,
          prompt,
          size,
          ...(model ? { model } : {}),
        },
      }),
      cache: 'no-store',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }

    if (!res.ok) {
      const detail = text.trim().slice(0, 400) || `HTTP ${res.status}`;
      return { ok: false, imageUrl: null, requestId: null, endpointId: null, error: `Sim image failed: ${detail}` };
    }

    const parsed = readSimImagePayload(body);
    if (!parsed.imageUrl) {
      return {
        ok: false,
        imageUrl: null,
        requestId: parsed.requestId,
        endpointId: parsed.endpointId,
        error: 'Sim workflow returned no imageUrl.',
      };
    }
    return { ok: true, imageUrl: parsed.imageUrl, requestId: parsed.requestId, endpointId: parsed.endpointId, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const aborted = message.toLowerCase().includes('abort');
    return {
      ok: false,
      imageUrl: null,
      requestId: null,
      endpointId: null,
      error: aborted ? 'Sim image timed out.' : `Sim image failed: ${message}`,
    };
  }
}

function readSimImagePayload(body: unknown): {
  imageUrl: string | null;
  requestId: string | null;
  endpointId: string | null;
} {
  const roots: unknown[] = [body];
  if (isRecord(body)) {
    roots.push(body.output, body.data, body.result, body.response);
    if (isRecord(body.data)) roots.push(body.data.output);
    if (isRecord(body.output)) roots.push(body.output.data);
  }

  for (const root of roots) {
    if (!isRecord(root)) continue;
    const imageUrl = readHttpsUrl(root.imageUrl) ?? readHttpsUrl(root.image_url) ?? readHttpsUrl(root.url);
    if (imageUrl) {
      return {
        imageUrl,
        requestId: readString(root.requestId) || readString(root.request_id) || null,
        endpointId: readString(root.endpointId) || readString(root.endpoint_id) || null,
      };
    }
  }

  // Some executes nest the Response block under output.<blockId>
  if (isRecord(body) && isRecord(body.output)) {
    for (const value of Object.values(body.output)) {
      if (!isRecord(value)) continue;
      const imageUrl = readHttpsUrl(value.imageUrl) ?? readHttpsUrl(value.image_url);
      if (imageUrl) {
        return {
          imageUrl,
          requestId: readString(value.requestId) || null,
          endpointId: readString(value.endpointId) || null,
        };
      }
    }
  }

  return { imageUrl: null, requestId: null, endpointId: null };
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readHttpsUrl(value: unknown): string | null {
  const text = readString(value);
  return /^https:\/\//i.test(text) ? text : null;
}
