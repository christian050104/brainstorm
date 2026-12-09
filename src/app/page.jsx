import App from '../App';
import { localDay } from '../domain/opsEngine';
import { readOrInitWorkspace } from '../domain/workspaceStore';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const initialWorkspace = await readOrInitWorkspace();
  const serverToday = localDay();
  return <App initialWorkspace={initialWorkspace} serverToday={serverToday} />;
}
