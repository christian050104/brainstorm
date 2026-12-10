import { proxyToPython } from '@/lib/server/pythonApiProxy';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  return proxyToPython(request, '/api/reminders/automation/preview');
}
