import { describe, expect, it } from 'vitest';
import { createDemoSeed, createBoardSeed } from '@/lib/domain/seedData';
import { expandBoardWorkspace } from '@/lib/domain/boardSeed';
import { getClosingErrors, validateWorkspaceState } from '@/lib/domain/opsEngine';

describe('large board dataset', () => {
  const today = '2026-12-09';
  it('adds sixty balanced issues without changing any original record', () => {
    const original = createDemoSeed(today);
    const saved = structuredClone(original);
    const expanded = expandBoardWorkspace(original,today);
    expect(original).toEqual(saved);
    expect(expanded.issues).toHaveLength(60);
    expect(expanded.issues.slice(0,12)).toEqual(original.issues);
    expect(expanded.actions.slice(0,original.actions.length)).toEqual(original.actions);
    for (const status of ['open','active','blocked','review','closed']) expect(expanded.issues.filter((issue)=>issue.status===status)).toHaveLength(12);
    expect(validateWorkspaceState(expanded)).toBe(true);
    expect(expandBoardWorkspace(expanded,today)).toBe(expanded);
  });
  it('keeps generated review and closed cases consistent with close requirements', () => {
    const state = createBoardSeed(today);
    for (const issue of state.issues.slice(12).filter((item)=>['review','closed'].includes(item.status))) {
      expect(getClosingErrors(state,issue.id)).toEqual([]);
      expect(issue.closure.requestedBy).not.toBe(issue.reviewer);
      if (issue.status==='closed') expect(issue.closure.approvedBy).toBe(issue.reviewer);
    }
  });
});
