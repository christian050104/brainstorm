import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import LoginForm from '@/features/auth/LoginForm';
import { PYTHON_API_URL } from '@/lib/server/pythonApiProxy';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('momentum_session')?.value;

  let backendOnline = false;
  let alreadyLoggedIn = false;
  try {
    const healthRes = await fetch(`${PYTHON_API_URL}/api/health`, { cache: 'no-store' });
    backendOnline = healthRes.ok;

    if (token && backendOnline) {
      const meRes = await fetch(`${PYTHON_API_URL}/api/auth/me`, {
        headers: { cookie: `momentum_session=${token}` },
        cache: 'no-store',
      });
      alreadyLoggedIn = meRes.ok;
    }
  } catch {
    backendOnline = false;
  }

  // redirect() throws internally, so it must stay outside the try/catch above.
  if (alreadyLoggedIn) {
    redirect('/');
  }

  return <LoginForm backendOnline={backendOnline} />;
}
