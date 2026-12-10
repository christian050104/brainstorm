import { proxyToPython } from '@/lib/server/pythonApiProxy';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { id } = await params;
  return proxyToPython(request, `/api/reminders/automation/runs/${encodeURIComponent(id)}`);
}
