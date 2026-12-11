// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CadenceEvaluationView from '@/features/evaluation/CadenceEvaluationView';
import { computeNavBadges } from '@/lib/domain/opsEngine';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-11';

function setup(actorId) {
  const state = createDemoSeed(today);
  const actor = state.users.find((u) => u.id === actorId);
  render(<CadenceEvaluationView state={state} actor={actor} today={today} onOpenIssue={vi.fn()} onEvaluate={vi.fn()} />);
  return { state, actor };
}

describe('Evaluasi Berkala scope', () => {
  afterEach(cleanup);

  it('opens on exactly the issues the sidebar badge counts, for someone who owns issues', () => {
    const state = createDemoSeed(today);
    const owner = state.users.find((u) => !['Admin', 'OM', 'Management', 'Analyst'].includes(u.role) && state.issues.some((i) => i.owner === u.id && i.status !== 'closed'));
    const { evalDue } = computeNavBadges(state, owner, today);
    cleanup();
    setup(owner.id);
    const due = screen.getByRole('button', { name: new RegExp(`Perlu dievaluasi \\(${evalDue}\\)`) });
    expect(due.getAttribute('aria-pressed')).toBe(evalDue ? 'true' : 'false');
    // team-wide view is one click away and bigger than "mine"
    expect(screen.getByRole('button', { name: /Seluruh tim/ })).toBeTruthy();
  });

  it('shows no duplicate team scope to admin-level roles and lets them switch to all schedules', () => {
    const state = createDemoSeed(today);
    const admin = state.users.find((u) => u.role === 'OM');
    setup(admin.id);
    expect(screen.queryByRole('button', { name: /Seluruh tim/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Semua jadwal/ }));
    expect(screen.getByRole('button', { name: /Semua jadwal/ }).getAttribute('aria-pressed')).toBe('true');
  });
});
