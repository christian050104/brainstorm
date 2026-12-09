import { describe, expect, it } from 'vitest';
import { exportWorkspaceCsv, getLatestEvaluation } from './opsEngine';
import { createCleanWorkspace, createDemoSeed } from './seedData';

// Parse quoted CSV fields to assert column alignment, including commas and quotes.
function parseCsv(text) {
  const rows = []; let row = []; let field = ''; let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) { row.push(field); field = ''; }
    else if (char === '\n' && !quoted) { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += char;
  }
  row.push(field); rows.push(row);
  return rows;
}
const today = '2026-12-09';
const snapshotAt = '2026-12-09T06:00:00.000Z';

describe('issue and action report export', () => {
  it('includes all issues and actions, without losing issues that have no action', () => {
    const workspace = createDemoSeed(today);
    const [headers, ...rows] = parseCsv(exportWorkspaceCsv(workspace, today, snapshotAt));
    expect(headers).toHaveLength(43);
    expect(rows.every((row) => row.length === headers.length)).toBe(true);
    expect(rows).toHaveLength(14); // 8 actions + 6 issues that have no actions.
    const index = (name) => headers.indexOf(name);
    expect(new Set(rows.map((row) => row[index('ID Issue')])).size).toBe(12);
    expect(rows.filter((row) => row[index('ID Action')])).toHaveLength(8);
    expect(rows.some((row) => row[index('Status Issue')] === 'Closed')).toBe(true);
    const withoutAction = rows.find((row) => row[0] === 'ISS-012');
    expect(withoutAction[index('ID Action')]).toBe('');
    expect(withoutAction[index('Aktual Terbaru')]).toBe('');
    expect(withoutAction[index('Judul Action')]).toBe('Belum ada action');
    expect(rows.every((row) => row[index('Data Diambil Pada')] === snapshotAt)).toBe(true);
  });

  it('exports the latest evaluation, issue deadline, numeric target, and checklist totals accurately', () => {
    const workspace = createDemoSeed(today);
    workspace.evaluations.push({ ...workspace.evaluations[0], id: 'LATEST', issue: 'ISS-001', actual: 0,
      evidence: 'Bukti, "diperiksa"', observation: 'Baris satu\nBaris dua', createdAt: '2026-12-09T05:00:00Z' });
    const latest = getLatestEvaluation(workspace, 'ISS-001');
    const [headers, ...rows] = parseCsv(exportWorkspaceCsv(workspace, today, snapshotAt));
    const value = (row, name) => row[headers.indexOf(name)];
    const row = rows.find((item) => value(item, 'ID Action') === 'ACT-001');
    const action = workspace.actions.find((item) => item.id === 'ACT-001');
    expect(value(row, 'Aktual Terbaru')).toBe('0');
    expect(value(row, 'Evaluasi Terbaru Pada')).toBe(latest.createdAt);
    expect(value(row, 'Bukti Evaluasi Terbaru')).toBe('Bukti, "diperiksa"');
    expect(value(row, 'Catatan Evaluasi Terbaru')).toBe('Baris satu Baris dua');
    expect(value(row, 'Target')).toBe('10');
    expect(value(row, 'Tenggat Issue')).toBe(workspace.issues[0].due);
    expect(Number(value(row, 'Checklist Selesai')) + Number(value(row, 'Checklist Belum Selesai'))).toBe(action.checklist.length);
  });

  it('exports user-entered formulas as text while preserving actual negative numbers', () => {
    const workspace = createDemoSeed(today);
    workspace.issues[0].title = '=HYPERLINK("example")';
    workspace.issues[0].baseline = -5;
    workspace.actions[0].nextStep = '@SUM(1,2)';
    const [headers, ...rows] = parseCsv(exportWorkspaceCsv(workspace, today, snapshotAt));
    const row = rows.find((item) => item[headers.indexOf('ID Action')] === 'ACT-001');
    expect(row[headers.indexOf('Judul Issue')]).toBe("'=HYPERLINK(\"example\")");
    expect(row[headers.indexOf('Langkah Berikutnya')]).toBe("'@SUM(1,2)");
    expect(row[headers.indexOf('Baseline')]).toBe('-5');
  });

  it('exports only headers for an empty workspace', () => {
    expect(parseCsv(exportWorkspaceCsv(createCleanWorkspace(), today, snapshotAt))).toHaveLength(1);
  });
});
