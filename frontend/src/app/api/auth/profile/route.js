import { proxyToPython } from '@/lib/server/pythonApiProxy';

export const dynamic = 'force-dynamic';

export async function PATCH(request) {
  return proxyToPython(request, '/api/auth/profile');
}
