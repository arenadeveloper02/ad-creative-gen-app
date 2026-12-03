import { NextResponse } from 'next/server';
import { getArenaEmailId } from '@/lib/arena-email';

const SIM_BASE_URL =
  process.env.ARENA_SIM_BASE_URL?.trim() || 'https://agent.thearena.ai';
const SIM_API_KEY =
  process.env.ARENA_REQUEST_ACCESS_API_KEY?.trim() ||
  process.env.ARENA_USAGE_API_KEY?.trim() ||
  '';
const SIM_BILLING_EMAIL =
  process.env.ARENA_REQUEST_ACCESS_BILLING_EMAIL?.trim() ||
  'platform_admin@position2.com';
const REQUEST_ACCESS_WORKFLOW_ID =
  process.env.ARENA_REQUEST_ACCESS_WORKFLOW_ID?.trim() ||
  '520626a1-e713-4f8f-ae0c-cc8f548a5c1f';
const AD_AGENT_NAME =
  process.env.ARENA_AD_AGENT_NAME?.trim() || 'Ad Creative Generator';
const AD_WORKFLOW_ID = process.env.ARENA_AD_WORKFLOW_ID?.trim() || '';
const AD_WORKSPACE_ID = process.env.ARENA_AD_WORKSPACE_ID?.trim() || '';

export const dynamic = 'force-dynamic';

export async function POST() {
  const email = (await getArenaEmailId())?.trim() ?? '';
  if (!email.includes('@')) {
    return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  }
  if (!SIM_API_KEY) {
    return NextResponse.json(
      { error: 'Request access is not configured (missing API key).' },
      { status: 500 },
    );
  }
  if (!AD_WORKFLOW_ID || !AD_WORKSPACE_ID) {
    return NextResponse.json(
      {
        error:
          'Request access is not configured (set ARENA_AD_WORKFLOW_ID and ARENA_AD_WORKSPACE_ID).',
      },
      { status: 500 },
    );
  }

  const upstreamUrl = `${SIM_BASE_URL}/api/v2/workflows/${REQUEST_ACCESS_WORKFLOW_ID}/execute`;

  try {
    const upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': SIM_API_KEY,
        'X-Sim-Email': SIM_BILLING_EMAIL, // fixed Sim user — NOT the new user
      },
      body: JSON.stringify({
        input: {
          agent_name: AD_AGENT_NAME,
          requested_user_email: email,
          workflow_id: AD_WORKFLOW_ID,
          requested_user_name: email,
          workspace_id: AD_WORKSPACE_ID,
        },
      }),
      cache: 'no-store',
    });

    const text = await upstream.text();
    if (!upstream.ok) {
      return NextResponse.json(
        { error: 'Failed to submit access request', details: text.slice(0, 500) },
        { status: upstream.status },
      );
    }

    return NextResponse.json({
      success: true,
      status: 'requested',
      message:
        "Request received. Our team is working on it, and you'll be notified once access is granted.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: 'Failed to submit access request', details: message },
      { status: 500 },
    );
  }
}
