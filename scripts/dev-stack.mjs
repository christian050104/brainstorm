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
}

main().catch((err) => {
  console.error('[momentum] Gagal menjalankan stack:', err);
  process.exit(1);
});
