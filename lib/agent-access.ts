import { getArenaEmailId } from '@/lib/arena-email';

const SIM_USAGE_URL =
  process.env.ARENA_USAGE_URL?.trim() || 'https://agent.thearena.ai/api/usage/ad-agent';
const SIM_USAGE_API_KEY =
  process.env.ARENA_ACCESS_CHECK_API_KEY?.trim() ||
  process.env.ARENA_USAGE_API_KEY?.trim() ||
  '';

/**
 * Same allow-list as Video Gen / ABM (`chat.allowed_emails` on the Ad Creative
 * Generator app row). True means this person may open the builder. A failed
 * lookup stays open so a Sim outage does not lock people who are already allowed.
 */
export async function canOpenAdAgent(): Promise<boolean> {
  const email = await getArenaEmailId();
  if (!email) return false;
  if (!SIM_USAGE_API_KEY) {
    console.error('Ad agent access check skipped: missing ARENA_ACCESS_CHECK_API_KEY');
    return true;
  }
  try {
    const res = await fetch(`${SIM_USAGE_URL}?email=${encodeURIComponent(email)}`, {
      headers: { 'x-api-key': SIM_USAGE_API_KEY },
      cache: 'no-store',
    });
    if (!res.ok) {
      console.error(`Ad agent access check failed: HTTP ${res.status}`);
      return true;
    }
    const body: unknown = await res.json();
    if (typeof body !== 'object' || body === null) return true;
    const found = 'found' in body && body.found === true;
    const allowed = 'allowed' in body && body.allowed === true;
    if (!found) return true;
    return allowed;
  } catch (error) {
    console.error('Ad agent access check failed', error);
    return true;
  }
}
