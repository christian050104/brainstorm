import { proxyToPython } from '@/lib/server/pythonApiProxy';

export const dynamic = 'force-dynamic';

export async function PATCH(request, context) {
  const { id } = await context.params;
  return proxyToPython(request, `/api/users/${encodeURIComponent(id)}`);
}
