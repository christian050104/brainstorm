// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import OrgSetupView from '@/features/team/OrgSetupView';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-11';
afterEach(cleanup);

describe('Struktur tim sebagai bagan', () => {
  it('draws OM on top, coordinators and direct staff below, and each team as a branch', async () => {
    const state = createDemoSeed(today);
    const om = state.users.find((u) => u.id === 'om-jolly');
    const onSelect = vi.fn();
    render(<OrgSetupView state={state} actor={om} today={today} onSelectPicChecklist={onSelect} />);
    const chart = screen.getByRole('region', { name: 'Bagan struktur tim' });
    const tree = chart.querySelector('.org-tree');
    // Level 1: the OM alone at the top.
    const top = tree.querySelector(':scope > ul > li');
    expect(top.textContent).toMatch(/Jolly Fitrah Biltomi/);
    // Level 2: everyone who reports straight to the OM, coordinators first.
    const level2 = [...top.querySelectorAll(':scope > ul > li')];
    expect(level2[0].textContent).toMatch(/^Tim /);
    expect(level2.some((li) => /Jhon/.test(li.textContent))).toBe(true);
    // Level 3 hangs off its coordinator as a downward branch.
    const harry = level2.find((li) => /Tim Harry Kurniawan R/.test(li.textContent));
    expect(harry.querySelector('.org-branch')).toBeTruthy();
    // Shared members are marked instead of silently duplicated.
    expect(within(chart).getAllByText(/^Juga melapor ke /).length).toBeGreaterThan(0);
    await userEvent.setup().click(within(top).getAllByRole('button', { name: /action ·/ })[0]);
    expect(onSelect).toHaveBeenCalledWith('om-jolly');
  });
});
