import ExcelJS from 'exceljs';
import {
  ACTION_STATUS, CADENCE_OPTIONS, EFFORT_LEVELS, IMPACT_LEVELS, ISSUE_STATUS, SOURCE_TYPES,
  classifyActionQuadrant, computeIssuePriority, computeIssueProgress, findUser,
  getLatestEvaluation, localDay,
} from './opsEngine.js';

const GRID = 'D9D9D9';
const day = (value) => value ? new Date(`${value.slice(0, 10)}T00:00:00Z`) : null;
const stamp = (value) => {
  if (!value) return '';
  // Timestamps without an offset in the workspace are already local office time.
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(value)) return value.replace('T', ' ') + ' WIB';
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) + ' WIB';
};
const col = (header, key, width = 22, type = 'text') => ({ header, key, width, type });
function addSheet(workbook, name, title, columns, records, snapshotAt) {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: 'frozen', xSplit: Math.min(2, columns.length - 1), ySplit: 2, showGridLines: true, zoomScale: 90 }],
    pageSetup: { paperSize: columns.length > 14 ? 8 : 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:2' },
    headerFooter: { oddHeader: `&L${title}&RArea 1`, oddFooter: `&LData diambil: ${stamp(snapshotAt)}&C&P / &N` },
  });
  sheet.columns = columns.map(({ key, width, header }) => ({ key, width: Math.max(width, header.length + 3) }));
  sheet.getRow(1).height = 12;
  const header = sheet.getRow(2);
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = column.header;
    cell.font = { name: 'Calibri', bold: true, size: 11, color: { argb: '000000' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
    cell.border = Object.fromEntries(['top', 'bottom', 'left', 'right'].map((side) => [side, { style: 'thin', color: { argb: GRID } }]));
  });
  header.height = 24;
  records.forEach((record) => {
    const row = sheet.addRow(record);
    columns.forEach((column, columnIndex) => {
      const cell = row.getCell(columnIndex + 1);
      // Preserve full text in the cell; compact rows display one line like a data register.
      cell.font = { name: 'Calibri', size: 11, color: { argb: '000000' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF' } };
      cell.alignment = { vertical: 'middle', wrapText: false, horizontal: ['number', 'percent'].includes(column.type) ? 'right' : 'left' };
      cell.border = Object.fromEntries(['top', 'bottom', 'left', 'right'].map((side) => [side, { style: 'thin', color: { argb: GRID } }]));
      if (column.type === 'date') cell.numFmt = 'dd mmm yyyy';
      if (column.type === 'number') cell.numFmt = '#,##0.##';
      if (column.type === 'percent') cell.numFmt = '0%';
    });
    row.height = 20;
  });
  sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: Math.max(2, sheet.rowCount), column: columns.length } };
  sheet.pageSetup.printArea = `A1:${sheet.getColumn(columns.length).letter}${sheet.rowCount}`;
  return sheet;
}

export function createWorkspaceWorkbook(state, today = localDay(), snapshotAt = new Date().toISOString()) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Momentum Ops';
  workbook.title = 'Laporan Operasional Collection Area 1';
  workbook.created = new Date(snapshotAt);
  workbook.views = [{ activeTab: 1 }];
  const context = new Map(state.issues.map((issue) => [issue.id, issue]));
  const user = (id) => findUser(state.users, id).name;
  const decision = { continue: 'Lanjutkan action', change: 'Revisi / tambah action', request: 'Ajukan verifikasi close' };
  const activeIds = new Set(state.issues.filter((issue) => issue.status !== 'closed').map((issue) => issue.id));
  const openActions = state.actions.filter((action) => activeIds.has(action.issue) && action.status !== 'done');
  addSheet(workbook, 'Ringkasan', 'RINGKASAN OPERASIONAL', [col('Indikator', 'label', 36), col('Nilai', 'value', 24), col('Keterangan', 'note', 95)], [
    { label: 'Workspace', value: state.workspaceName, note: 'Sumber: data yang sudah tersimpan di aplikasi; bukan penarikan transaksi dari sistem lain.' },
    { label: 'Total issue', value: state.issues.length, note: 'Jumlah ID issue unik pada sheet Issue.' },
    { label: 'Issue belum closed', value: activeIds.size, note: 'Termasuk issue yang menunggu verifikasi.' },
    { label: 'Issue closed', value: state.issues.length - activeIds.size, note: 'Issue berstatus Closed.' },
    { label: 'Total action', value: state.actions.length, note: 'Jumlah ID action unik pada sheet Action.' },
    { label: 'Action belum selesai', value: openActions.length, note: 'Action belum selesai pada issue yang belum closed.' },
    { label: 'Action terlambat', value: openActions.filter((action) => action.due < today).length, note: `Tenggat sebelum ${today}; tidak termasuk action selesai atau issue closed.` },
    { label: 'Menunggu verifikasi close', value: state.issues.filter((issue) => issue.status === 'review').length, note: 'Perlu pemeriksaan dan keputusan close.' },
    { label: 'Evaluasi tercatat', value: state.evaluations.length, note: 'Seluruh riwayat pengukuran pada sheet Evaluasi, bukan hanya evaluasi terbaru.' },
    { label: 'Data diambil', value: stamp(snapshotAt), note: 'Laporan adalah snapshot pada waktu ini; perubahan berikutnya memerlukan unduhan ulang.' },
    { label: 'Penyimpanan server terakhir', value: stamp(state.updatedOnServerAt) || 'Belum tersedia', note: 'Waktu pembaruan workspace jika tercatat.' },
    { label: 'Cara membaca', value: '5 sheet', note: 'Issue: satu baris per issue. Action: satu baris per action. Evaluasi: satu baris per evaluasi. Checklist: satu baris per item. Hubungkan dengan ID Issue / ID Action.' },
  ], snapshotAt);

  addSheet(workbook, 'Issue', 'REGISTER ISSUE', [
    col('ID Issue','id',15), col('Judul Issue','title',55), col('Status','status',22), col('Prioritas','priority',12),
    col('Lokasi / Site','location',35), col('Kategori','category',26), col('Pemilik Issue','owner',27), col('Pemeriksa Close','reviewer',27),
    col('Tenggat Issue','due',18,'date'), col('Ritme Evaluasi','cadence',18), col('Evaluasi Berikutnya','nextReview',19,'date'),
    col('Indikator','metric',48), col('Baseline','baseline',15,'number'), col('Aktual Terbaru','actual',17,'number'), col('Arah Target','direction',18), col('Target','target',15,'number'), col('Satuan','unit',15),
    col('Checklist Selesai','checklist',18,'percent'), col('Sumber Temuan','source',24), col('Detail Sumber','sourceDetail',50), col('Akar Masalah','rootCause',38), col('Bukti / Kondisi Awal','evidence',65), col('Syarat Close','closeCriteria',65),
  ], state.issues.map((issue) => ({ ...issue, status: ISSUE_STATUS[issue.status]?.short || issue.status, priority: computeIssuePriority(issue), owner:user(issue.owner), reviewer:user(issue.reviewer), due:day(issue.due), nextReview:day(issue.nextReview), cadence:CADENCE_OPTIONS[issue.cadence]?.label || issue.cadence, baseline:Number(issue.baseline), target:Number(issue.target), actual:getLatestEvaluation(state,issue.id)?.actual == null ? null : Number(getLatestEvaluation(state,issue.id).actual), direction:issue.direction==='up'?'Minimal (>=)':'Maksimal (<=)', checklist:computeIssueProgress(state,issue.id).checklistPct/100, source:SOURCE_TYPES[issue.sourceType]?.short || issue.sourceType })), snapshotAt);

  addSheet(workbook, 'Action', 'RENCANA DAN PROGRES ACTION', [
    col('ID Action','id',15), col('ID Issue','issue',15), col('Judul Action','title',58), col('PIC','pic',27), col('Status','status',25), col('Tenggat','due',18,'date'),
    col('Kuadran Prioritas','quadrant',25), col('Dampak','impact',18), col('Effort','effort',18), col('Estimasi Hasil','expectedImpact',55), col('Checklist Selesai','done',18,'number'), col('Belum Selesai','remaining',18,'number'), col('Total Checklist','total',18,'number'), col('Progres Checklist','progress',19,'percent'), col('Kendala / Blocker','blocker',55), col('Langkah Berikutnya','nextStep',60), col('Update Terakhir (WIB)','updated',27),
  ], state.actions.map((action) => {
    const done=action.checklist.filter((item)=>item.done).length; const total=action.checklist.length;
    return {...action, pic:user(action.pic), status:ACTION_STATUS[action.status]?.label || action.status, due:day(action.due), quadrant:classifyActionQuadrant(action).label, impact:IMPACT_LEVELS[action.impactLevel]?.label || action.impactLevel, effort:EFFORT_LEVELS[action.effortLevel]?.label || action.effortLevel, done, remaining:total-done, total, progress:total?done/total:0, updated:stamp(action.updatedAt)};
  }), snapshotAt);

  addSheet(workbook, 'Evaluasi', 'RIWAYAT EVALUASI HASIL', [
    col('ID Evaluasi','id',20), col('ID Issue','issue',15), col('Indikator','metric',48), col('Aktual','actual',15,'number'), col('Satuan','unit',14), col('Catatan Hasil','observation',65), col('Bukti Pengukuran','evidence',65), col('Keputusan','decision',27), col('Dicatat Oleh','actor',27), col('Dicatat Pada (WIB)','created',27), col('Evaluasi Berikutnya','nextReview',20,'date'),
  ], [...state.evaluations].sort((a,b)=>a.issue.localeCompare(b.issue)||b.createdAt.localeCompare(a.createdAt)).map((evaluation)=>({...evaluation, metric:context.get(evaluation.issue)?.metric || '', unit:context.get(evaluation.issue)?.unit || '', actual:Number(evaluation.actual), decision:decision[evaluation.decision] || evaluation.decision, actor:user(evaluation.actor), created:stamp(evaluation.createdAt), nextReview:day(evaluation.nextReview)})),snapshotAt);

  addSheet(workbook, 'Checklist', 'RINCIAN CHECKLIST PIC', [
    col('ID Checklist','id',22), col('ID Action','action',16), col('ID Issue','issue',16), col('PIC','pic',28), col('Langkah Checklist','text',85), col('Status Checklist','completion',23), col('Tenggat Action','due',20,'date'),
  ], state.actions.flatMap((action)=>action.checklist.map((item)=>({...item, action:action.id, issue:action.issue, pic:user(action.pic), completion:item.done?'Selesai':'Belum selesai', due:day(action.due)}))),snapshotAt);
  return workbook;
}

export async function exportWorkspaceXlsx(state, today = localDay(), snapshotAt = new Date().toISOString()) {
  return createWorkspaceWorkbook(state, today, snapshotAt).xlsx.writeBuffer();
}
