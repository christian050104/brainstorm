import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { createDemoSeed, createCleanWorkspace } from './seedData';
import { createWorkspaceWorkbook, exportWorkspaceXlsx } from './workbookExport';

const today = '2026-12-09';
const snapshotAt = '2026-12-09T06:30:00.000Z';
const at = (sheet, key, row = 3) => sheet.getRow(row).getCell(sheet.getColumn(key).number);

describe('formatted Excel workbook', () => {
  it('separates issue, action, all evaluations, and checklist records without duplicates', () => {
    const seed = createDemoSeed(today);
    const book = createWorkspaceWorkbook(seed, today, snapshotAt);
    expect(book.worksheets.map((sheet) => sheet.name)).toEqual(['Ringkasan', 'Issue', 'Action', 'Evaluasi', 'Checklist']);
    expect(book.getWorksheet('Issue').rowCount - 2).toBe(seed.issues.length);
    expect(book.getWorksheet('Action').rowCount - 2).toBe(seed.actions.length);
    expect(book.getWorksheet('Evaluasi').rowCount - 2).toBe(seed.evaluations.length);
    expect(book.getWorksheet('Checklist').rowCount - 2).toBe(seed.actions.reduce((sum, action) => sum + action.checklist.length, 0));
    const issue = book.getWorksheet('Issue');
    expect(at(issue, 'actual').value).toBe(8);
    expect(at(issue, 'target').value).toBe(10);
    expect(at(issue, 'due').value).toBeInstanceOf(Date);
    expect(at(issue, 'actual', 9).value).toBeNull(); // ISS-007 has no evaluation.
    const action = book.getWorksheet('Action');
    expect(at(action, 'done').value + at(action, 'remaining').value).toBe(at(action, 'total').value);
  });

  it('formats sheets with compact white rows, bold headers, grid borders, filters and frozen headings', () => {
    const book = createWorkspaceWorkbook(createDemoSeed(today), today, snapshotAt);
    for (const sheet of book.worksheets) {
      expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 2, showGridLines: true });
      expect(sheet.getRow(2).height).toBe(24);
      expect(sheet.autoFilter.from.row).toBe(2);
      expect(sheet.getRow(3).getCell(1).alignment.wrapText).toBe(false);
      expect(sheet.getColumn(1).width).toBeGreaterThanOrEqual(15);
      expect(sheet.pageSetup.orientation).toBe('landscape');
    }
    const issue = book.getWorksheet('Issue');
    expect(issue.getRow(3).height).toBe(20);
    expect(issue.getRow(2).getCell(1).font.bold).toBe(true);
    expect(issue.getRow(3).getCell(1).border.bottom.style).toBe('thin');
    expect(book.views[0].activeTab).toBe(1);
    expect(issue.model.merges || []).toHaveLength(0);
    expect(at(issue, 'priority').fill.fgColor.argb).toBe('FFFFFF');
    expect(at(issue, 'checklist').numFmt).toBe('0%');
    expect(at(issue, 'due').numFmt).toBe('dd mmm yyyy');
  });

  it('writes a real XLSX that reloads with separate cells, Unicode text, numbers and literal formula-like strings', async () => {
    const seed = createDemoSeed(today);
    seed.issues[0].title = '=SUM(1,2)';
    seed.actions[0].title = 'Tindak lanjut → PIC, "Medan"';
    seed.evaluations[0].actual = 0;
    const bytes = await exportWorkspaceXlsx(seed, today, snapshotAt);
    expect(bytes[0]).toBe(0x50); expect(bytes[1]).toBe(0x4b); // XLSX is a ZIP container.
    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(bytes);
    const issue = loaded.getWorksheet('Issue');
    expect(issue.getCell('A3').value).toBe('ISS-001');
    expect(issue.getCell('B3').value).toBe('=SUM(1,2)');
    expect(issue.getCell('B3').type).toBe(ExcelJS.ValueType.String);
    expect(loaded.getWorksheet('Action').getCell('C3').value).toBe('Tindak lanjut → PIC, "Medan"');
    expect(issue.getCell('N3').value).toBe(0);
    expect(issue.getCell('P3').value).toBe(10);
    expect(issue.getCell('I3').value).toBeInstanceOf(Date);
  });

  it('supports an empty workspace with headers on every sheet', async () => {
    const book = createWorkspaceWorkbook(createCleanWorkspace(), today, snapshotAt);
    expect(book.getWorksheet('Issue').rowCount).toBe(2);
    expect(book.getWorksheet('Action').rowCount).toBe(2);
    expect(await book.xlsx.writeBuffer()).toBeTruthy();
  });
});
