import { promises as fs } from 'node:fs';
import path from 'node:path';
import { localDay, normalizeLegacyOrV2State } from './opsEngine';
import { DEFAULT_USERS, createBoardSeed as createDemoSeed } from './seedData';

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'workspace.json');
const CURRENT_ORG_VERSION = 'telkomsel-infomedia-area1-jhon-v1';

export async function readOrInitWorkspace() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);

    // Auto-upgrade older demo seed to the new Telkomsel x Infomedia Area 1 Organization Setup
    if (parsed?.demo === true && parsed?.orgVersion !== CURRENT_ORG_VERSION) {
      const upgraded = createDemoSeed(localDay());
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(DATA_FILE, JSON.stringify(upgraded, null, 2), 'utf8');
      return upgraded;
    }

    return normalizeLegacyOrV2State(parsed, DEFAULT_USERS);
  } catch (err) {
    if (err.code === 'ENOENT') {
      const initial = createDemoSeed(localDay());
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(DATA_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    throw err;
  }
}

let writeQueue = Promise.resolve();

export function saveWorkspaceToDisk(candidate, expectedRevision) {
  const task = writeQueue.then(() => writeWorkspace(candidate, expectedRevision));
  writeQueue = task.catch(() => {});
  return task;
}

async function writeWorkspace(candidate, expectedRevision) {
  const current = await readOrInitWorkspace();
  if (expectedRevision !== (current.updatedOnServerAt || null)) {
    const error = new Error('Data server telah berubah. Ekspor salinan lokal lalu Sync sebelum menerapkan ulang perubahan.');
    error.status = 409;
    throw error;
  }
  const normalized = normalizeLegacyOrV2State(candidate, DEFAULT_USERS);
  const previousTime = Date.parse(current.updatedOnServerAt || '') || 0;
  const stamped = { ...normalized, updatedOnServerAt: new Date(Math.max(Date.now(), previousTime + 1)).toISOString() };
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempFile = `${DATA_FILE}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(stamped, null, 2), 'utf8');
  await fs.rename(tempFile, DATA_FILE);
  return stamped;
}
