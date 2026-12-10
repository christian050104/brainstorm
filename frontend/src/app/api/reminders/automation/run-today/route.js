import { proxyToPython } from '@/lib/server/pythonApiProxy';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  return proxyToPython(request, '/api/reminders/automation/run-today');
}
