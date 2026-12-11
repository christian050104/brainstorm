// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CadenceEvaluationView from '@/features/evaluation/CadenceEvaluationView';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-11';
describe('owner with one due and one later issue', () => {
  afterEach(cleanup);
  it('opens on the due scope', () => {
    const state = createDemoSeed(today);
    const actor = state.users.find((u) => u.role === 'SPV');
    state.issues = state.issues.map((i) => ({ ...i, status: 'closed' }));
    const [a, b, c] = state.issues;
    c.status = 'active'; c.owner = state.users.find((x) => x.id !== actor.id && x.role === 'TL').id; c.nextReview = today; c.cadence = 1; // someone else's overdue issue
    a.status = 'active'; a.owner = actor.id; a.nextReview = today; a.cadence = 7;
    b.status = 'active'; b.owner = actor.id; b.nextReview = '2026-12-16'; b.cadence = 7;
    render(<CadenceEvaluationView state={state} actor={actor} today={today} onOpenIssue={vi.fn()} onEvaluate={vi.fn()} />);
    const pressed = screen.getAllByRole('button', { pressed: true }).map((b) => b.textContent);
    expect(pressed).toEqual(['Perlu dievaluasi (1)']);
    expect(screen.getByRole('button', { name: /Perlu dievaluasi \(1\)/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('heading', { level: 2, name: /\(1 Issue\)/ })).toBeTruthy();
    // Switching to all of my issues keeps the due count visible next to the bigger list.
    fireEvent.click(screen.getByRole('button', { name: /Semua issue saya \(2\)/ }));
    const heading = screen.getByRole('heading', { level: 2, name: /\(2 Issue\)/ });
    expect(heading.textContent).toMatch(/1 perlu dievaluasi/);
  });
});
