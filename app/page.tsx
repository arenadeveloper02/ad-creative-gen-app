import ProjectsHome from '@/components/ProjectsHome';
import AgentDetails from '@/components/AgentDetails';
import { listProjects } from '@/lib/actions';
import { canOpenAdAgent } from '@/lib/agent-access';
import { currentOwnerEmail, getArenaEmailId } from '@/lib/arena-email';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string | string[] }>;
}) {
  const params = await searchParams;
  const open = params.open === '1' || (Array.isArray(params.open) && params.open.includes('1'));
  const allowed = await canOpenAdAgent();
  if (!open || !allowed) return <AgentDetails allowed={allowed} />;

  const email = (await getArenaEmailId()) ?? (await currentOwnerEmail());
  const projects = await listProjects(email);
  return (
    <div className="wrap wrap-fill">
      <ProjectsHome projects={projects} />
    </div>
  );
}
