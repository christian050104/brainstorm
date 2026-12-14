import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';

const args = new Set(process.argv.slice(2));
const isLan = args.has('--lan');
const isProd = args.has('--prod');
const rootDir = process.cwd();

/**
 * Root `.env.local` is the single config file for the whole stack. Next.js only reads env files
 * from its own project dir (`frontend/`), so load it here and pass it to both child processes.
 * Values already set in the real environment win.
 */
function loadRootEnv() {
  const file = path.join(rootDir, '.env.local');
  if (!fs.existsSync(file)) return {};
  const vars = {};
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

const childEnv = { ...loadRootEnv(), ...process.env };

function checkTcpPort(host, port, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

async function ensureMysqlRunning() {
  const mysqlUp = await checkTcpPort('127.0.0.1', 3306);
  if (mysqlUp) {
    console.log('[momentum] MySQL aktif di 127.0.0.1:3306');
    return;
  }
  const laragonStart = 'D:\\laragon\\start-momentum-mysql.cmd';
  if (fs.existsSync(laragonStart)) {
    console.log('[momentum] Menyalakan MySQL lokal melalui Laragon helper...');
    spawnSync('cmd.exe', ['/c', laragonStart], { stdio: 'inherit', cwd: rootDir });
  }
  const afterStart = await checkTcpPort('127.0.0.1', 3306, 2500);
  if (!afterStart) {
    console.error('[momentum] MySQL belum berjalan di 127.0.0.1:3306. Jalankan D:\\laragon\\start-momentum-mysql.cmd terlebih dahulu.');
    process.exit(1);
  }
}

async function main() {
  // A second launcher would start another Next.js on :3001 writing into the same build folder,
  // corrupting it (pages lose their CSS) and logging everyone out. Reuse the running app instead.
  if (await checkTcpPort('127.0.0.1', 3000)) {
    console.log('[momentum] Momentum Ops sudah berjalan di http://localhost:3000 — tidak menjalankan server kedua.');
    if (!args.has('--no-open') && childEnv.BROWSER !== 'none') await openBrowserWhenReady('http://localhost:3000/');
    process.exit(0);
  }

  await ensureMysqlRunning();

  console.log('[momentum] Memastikan skema & migrasi MySQL terbaru...');
  const migrate = spawnSync('python', ['-m', 'backend.app.seed'], {
    stdio: 'inherit',
    cwd: rootDir,
    env: childEnv,
  });
  if (migrate.status !== 0) {
    console.error('[momentum] Gagal menjalankan migrasi MySQL Python.');
    process.exit(migrate.status || 1);
  }

  // Every fresh start of the system logs everyone out, so the app always opens on the login page.
  console.log('[momentum] Mengakhiri semua sesi login lama (wajib login ulang setelah sistem dinyalakan)...');
  const revoke = spawnSync(
    'python',
    ['-c', 'from backend.app.services.auth_service import revoke_all_sessions; print(revoke_all_sessions())'],
    { encoding: 'utf8', cwd: rootDir, env: childEnv },
  );
  if (revoke.status === 0) {
    console.log(`[momentum] ${revoke.stdout.trim() || 0} sesi lama dihapus.`);
  } else {
    console.error('[momentum] Gagal menghapus sesi lama:', (revoke.stderr || '').trim());
  }

  const children = [];
  const shutdown = () => {
    for (const child of children) {
      if (!child.killed) {
        try {
          child.kill();
        } catch {
          // ignore
        }
      }
    }
  };

  process.on('SIGINT', () => {
    shutdown();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    shutdown();
    process.exit(0);
  });
  process.on('exit', shutdown);

  const apiAlreadyUp = await checkTcpPort('127.0.0.1', 8000);
  if (apiAlreadyUp) {
    console.log('[momentum] Python FastAPI sudah berjalan di http://127.0.0.1:8000');
  } else {
    console.log('[momentum] Menjalankan Python FastAPI di http://127.0.0.1:8000 ...');
    const pyArgs = ['-m', 'uvicorn', 'backend.app.main:app', '--host', '127.0.0.1', '--port', '8000'];
    if (!isProd) pyArgs.push('--reload', '--reload-dir', 'backend');
    const apiProc = spawn('python', pyArgs, {
      stdio: 'inherit',
      cwd: rootDir,
      env: childEnv,
    });
    children.push(apiProc);
    apiProc.on('exit', (code) => {
      if (code && code !== 0) {
        console.error(`[momentum] Python FastAPI berhenti dengan kode ${code}`);
      }
    });
  }

  const nextBin = path.join(rootDir, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (isProd && !fs.existsSync(path.join(rootDir, 'frontend', '.next', 'BUILD_ID'))) {
    console.log('[momentum] Build produksi belum ada, menjalankan "next build frontend" ...');
    const build = spawnSync(process.execPath, [nextBin, 'build', 'frontend'], { stdio: 'inherit', cwd: rootDir, env: childEnv });
    if (build.status !== 0) {
      console.error('[momentum] Build Next.js gagal.');
      process.exit(build.status || 1);
    }
  }
  const nextArgs = [nextBin, isProd ? 'start' : 'dev', 'frontend'];
  if (isLan) nextArgs.push('-H', '0.0.0.0');

  console.log(`[momentum] Menjalankan Next.js (${isProd ? 'production' : 'development'}) di http://localhost:3000 ...`);
  const webProc = spawn(process.execPath, nextArgs, {
    stdio: 'inherit',
    cwd: rootDir,
    env: childEnv,
  });
  children.push(webProc);

  webProc.on('exit', (code) => {
    shutdown();
    process.exit(code ?? 0);
  });

  if (!args.has('--no-open') && childEnv.BROWSER !== 'none') {
    openBrowserWhenReady('http://localhost:3000/login');
  }
}

/** Wait until Next.js accepts connections, then open the login page in the default browser (once). */
async function openBrowserWhenReady(url) {
  for (let i = 0; i < 120; i += 1) {
    if (await checkTcpPort('127.0.0.1', 3000, 500)) {
      // Let dev mode compile the login page first so the browser doesn't sit on a blank tab.
      try {
        await fetch(url, { redirect: 'manual' });
      } catch {
        // ignore — the browser will retry
      }
      console.log(`[momentum] Membuka ${url} di browser...`);
      const opener =
        process.platform === 'win32'
          ? ['cmd.exe', ['/c', 'start', '', url]]
          : process.platform === 'darwin'
            ? ['open', [url]]
            : ['xdg-open', [url]];
      try {
        spawn(opener[0], opener[1], { stdio: 'ignore', detached: true }).unref();
      } catch {
        console.log(`[momentum] Buka manual: ${url}`);
      }
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

main().catch((err) => {
  console.error('[momentum] Gagal menjalankan stack:', err);
  process.exit(1);
});
