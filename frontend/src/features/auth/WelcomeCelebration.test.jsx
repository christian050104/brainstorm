// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WelcomeCelebration, { WELCOME_FLAG, greetingFor } from '@/features/auth/WelcomeCelebration';

function stubStorage() {
  const m = new Map();
  Object.defineProperty(window, 'sessionStorage', {
    configurable: true,
    value: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) },
  });
}

describe('WelcomeCelebration', () => {
  beforeEach(stubStorage);
  afterEach(cleanup);

  it('picks the greeting from the hour', () => {
    expect(greetingFor(8)).toBe('Selamat pagi');
    expect(greetingFor(12)).toBe('Selamat siang');
    expect(greetingFor(16)).toBe('Selamat sore');
    expect(greetingFor(21)).toBe('Selamat malam');
  });

  it('stays hidden when the user did not just log in', () => {
    render(<WelcomeCelebration name="Jhon" role="Analyst" />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('greets by name and role once after login, and closes on click', () => {
    window.sessionStorage.setItem(WELCOME_FLAG, '1');
    const { unmount } = render(<WelcomeCelebration name="Jhon" role="Analyst" />);
    expect(screen.getByRole('status').textContent).toMatch(/Jhon/);
    expect(screen.getByRole('status').textContent).toMatch(/menganalisis/);
    expect(window.sessionStorage.getItem(WELCOME_FLAG)).toBeNull();
    fireEvent.click(screen.getByRole('status'));
    expect(screen.queryByRole('status')).toBeNull();
    unmount();
    render(<WelcomeCelebration name="Jhon" role="Analyst" />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
