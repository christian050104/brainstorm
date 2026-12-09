import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDemoSeed } from './seedData';

const disk = vi.hoisted(() => new Map());
vi.mock('node:fs', () => ({ promises: {
  readFile: vi.fn(async (file) => {
    if (!disk.has(file)) throw Object.assign(new Error('Missing'), { code: 'ENOENT' });
    return disk.get(file);
  }),
  mkdir: vi.fn(async () => {}),
  writeFile: vi.fn(async (file, data) => { disk.set(file, data); }),
  rename: vi.fn(async (from, to) => { disk.set(to, disk.get(from)); disk.delete(from); }),
} }));
import { readOrInitWorkspace, saveWorkspaceToDisk } from './workspaceStore';

describe('shared workspace revisions', () => {
  beforeEach(() => disk.clear());

  it('serializes simultaneous saves and rejects the stale client without overwriting data', async () => {
    const initial = await readOrInitWorkspace();
    const first = { ...initial, workspaceName: 'First update' };
    const second = { ...initial, workspaceName: 'Stale update' };
    const results = await Promise.allSettled([
      saveWorkspaceToDisk(first, null), saveWorkspaceToDisk(second, null),
    ]);
    expect(results[0].status).toBe('fulfilled');
    expect(results[1].status).toBe('rejected');
    expect(results[1].reason.status).toBe(409);
    expect((await readOrInitWorkspace()).workspaceName).toBe('First update');
    const revision = results[0].value.updatedOnServerAt;
    const next = await saveWorkspaceToDisk(second, revision);
    expect(next.updatedOnServerAt > revision).toBe(true);
    expect((await readOrInitWorkspace()).workspaceName).toBe('Stale update');
  });

  it('rejects invalid data without replacing the shared workspace', async () => {
    const initial = await readOrInitWorkspace();
    const broken = createDemoSeed('2026-12-09');
    broken.actions[0].status = 'done';
    await expect(saveWorkspaceToDisk(broken, null)).rejects.toThrow(/checklist/i);
    expect(await readOrInitWorkspace()).toEqual(initial);
  });
});
