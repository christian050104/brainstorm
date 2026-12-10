import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { paginateRows } from '@/components/ui/Pagination';
import IssueMappingView from '@/features/issues/IssueMappingView';
import { createDemoSeed } from '@/lib/domain/seedData';

describe('issue pagination', () => {
  it('splits twelve issues into eight rows and four rows without missing or repeating issues', () => {
    const issues = createDemoSeed('2026-12-09').issues;
    const first = paginateRows(issues, 1);
    const second = paginateRows(issues, 2);
    expect(first.rows).toHaveLength(8);
    expect(second.rows).toHaveLength(4);
    expect([first.from, first.to, first.totalPages]).toEqual([1, 8, 2]);
    expect([second.from, second.to]).toEqual([9, 12]);
    expect([...first.rows, ...second.rows].map((i) => i.id)).toEqual(issues.map((i) => i.id));
  });

  it('clamps the page after filtering and handles an empty result', () => {
    const issues = createDemoSeed('2026-12-09').issues;
    expect(paginateRows(issues.slice(0, 3), 2)).toMatchObject({ page: 1, from: 1, to: 3, totalPages: 1 });
    expect(paginateRows([], 2)).toMatchObject({ page: 1, from: 0, to: 0, total: 0, rows: [] });
    expect(paginateRows(issues, -1).page).toBe(1);
  });

  it('renders only eight register rows while retaining the full filtered count', () => {
    const html = renderToString(<IssueMappingView state={createDemoSeed('2026-12-09')} today="2026-12-09" onOpenIssue={() => {}} onNewIssue={() => {}} />);
    const body = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)[1];
    expect((body.match(/<tr /g) || [])).toHaveLength(8);
    const text = html.replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, '');
    expect(text).toContain('dari 12 issue');
    expect(text).toContain('Halaman 1 dari 2');
  });
});
