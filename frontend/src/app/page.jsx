import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import WorkspaceApp from '@/WorkspaceApp';
import { localDay } from '@/lib/domain/opsEngine';
import { PYTHON_API_URL } from '@/lib/server/pythonApiProxy';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('momentum_session')?.value;

  if (!token) {
    redirect('/login');
  }

  let data = null;
  let backendUnreachable = false;
  let sessionExpired = false;

  try {
    const res = await fetch(`${PYTHON_API_URL}/api/workspace`, {
      headers: { cookie: `momentum_session=${token}` },
      cache: 'no-store',
    });

    if (res.status === 401) {
      // Stale cookie (e.g. sessions are cleared on every system start). redirect() throws, so it must
      // run outside this try/catch — otherwise it is swallowed and shown as "backend belum berjalan".
      sessionExpired = true;
    } else if (res.ok) {
      data = await res.json();
    } else {
      backendUnreachable = true;
    }
  } catch {
    backendUnreachable = true;
  }

  if (sessionExpired) {
    redirect('/login');
  }

  if (backendUnreachable || !data?.ok) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-amber-300 bg-white p-7 shadow-sm space-y-4">
          <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
            Koneksi Backend Python &amp; MySQL
          </span>
          <h1 className="text-xl font-extrabold text-slate-900">
            Backend belum berjalan
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Aplikasi Momentum Ops kini terhubung ke <strong>Python FastAPI</strong> dan database{' '}
            <strong>MySQL 8.4 (momentum_ops)</strong>. Nyalakan seluruh layanan secara bersamaan melalui terminal:
          </p>
          <pre className="rounded-xl bg-slate-900 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto">
            npm run dev
          </pre>
        </div>
      </main>
    );
  }

  const serverToday = localDay();
  return (
    <WorkspaceApp
      initialWorkspace={data.workspace}
      currentUser={data.currentUser}
      serverToday={serverToday}
      features={data.features || {}}
    />
  );
}
