import { localDay, shiftDay, validateWorkspaceState } from '@/lib/domain/opsEngine';

/** Add deterministic presentation cases without replacing existing operational records. */
export function expandBoardWorkspace(workspace, today = localDay(), targetCount = 60) {
  if (workspace.issues.length >= targetCount) return workspace;
  const next = { ...workspace, issues: [...workspace.issues], actions: [...workspace.actions], evaluations: [...workspace.evaluations], logs: [...workspace.logs] };
  const owners = workspace.users.filter((user) => ['TL', 'SPV', 'Analyst'].includes(user.role));
  const reviewer = workspace.users.find((user) => user.role === 'OM') || workspace.users.find((user) => user.id !== owners[0]?.id);
  if (!owners.length || !reviewer) throw new Error('Daftar PIC dan pemeriksa diperlukan untuk data papan.');
  const topics = [
    ['Validasi alamat kunjungan belum lengkap', 'Alamat kunjungan tervalidasi', 'Visit & Field'],
    ['Kelengkapan callback PTP perlu ditingkatkan', 'PTP dengan jadwal callback lengkap', 'Proses & SOP'],
    ['Pencatatan hasil kontak belum konsisten', 'Hasil kontak tercatat lengkap', 'Data & Tools'],
    ['Kepatuhan script verifikasi perlu diperbaiki', 'Interaksi mengikuti script verifikasi', 'Kualitas & Script'],
    ['Pembagian beban kerja PIC belum merata', 'Penugasan sesuai kapasitas PIC', 'SDM & Kapasitas'],
    ['Dokumen eskalasi membutuhkan perbaikan', 'Eskalasi dengan bukti lengkap', 'Koordinasi Lintas Fungsi'],
  ];
  const statuses = ['open', 'active', 'blocked', 'review', 'closed'];
  const counts = Object.fromEntries(statuses.map((status) => [status, next.issues.filter((issue) => issue.status === status).length]));
  let number = Math.max(0, ...next.issues.map((issue) => Number(issue.id.match(/^ISS-(\d+)$/)?.[1]) || 0)) + 1;
  let index = 0;
  while (next.issues.length < targetCount) {
    const status = statuses.reduce((selected, candidate) => counts[candidate] < counts[selected] ? candidate : selected, statuses[0]);
    const [title, metric, category] = topics[index % topics.length];
    const region = ['SUMBAGUT', 'SUMBAGTENG', 'SUMBAGSEL'][Math.floor(index / 6) % 3];
    const channel = ['CTB Household', 'OBC Dunning', 'Mobile Visitor'][Math.floor(index / 18) % 3];
    const owner = owners[index % owners.length];
    const id = `ISS-${String(number).padStart(3, '0')}`;
    const actionId = `ACT-BOARD-${number}`;
    const evaluationId = `EVA-BOARD-${number}`;
    const finished = ['review', 'closed'].includes(status);
    const cadence = [1, 7, 14][index % 3];
    const createdAt = `${shiftDay(today, -7)}T09:00:00+07:00`;
    const updatedAt = `${shiftDay(today, finished ? -1 : -(index % 3))}T15:00:00+07:00`;
    const due = shiftDay(today, finished ? -1 : (index % 9) - 3);
    next.issues.push({
      id, title: `${title} - ${region} (${channel}, batch ${Math.floor(index / 54) + 1})`, category,
      location: `${region} - ${channel}`, sourceType: ['data_tools', 'interview_tl', 'audit_qc'][index % 3],
      sourceDetail: 'Skenario awal untuk meninjau papan dengan banyak issue; perlu validasi sebelum dipakai sebagai realisasi.',
      rootCause: 'Metode / Alur Kerja Belum Standar', owner: owner.id, reviewer: reviewer.id,
      metric, baseline: 60, target: 95, direction: 'up', unit: '%', due,
      impact: index % 3 === 0 ? 5 : 3, urgency: index % 3 === 0 ? 5 : 3, readiness: 4, effort: 2,
      evidence: 'Skenario beban data: kelengkapan awal 60% terhadap target 95%.',
      closeCriteria: 'Checklist lengkap dan hasil pengukuran minimal 95%, diverifikasi pemeriksa.',
      status, cadence, nextReview: shiftDay(today, cadence), createdAt, updatedAt,
      closure: finished ? { requestedBy: owner.id, requestedAt: updatedAt, evaluation: evaluationId,
        ...(status === 'closed' ? { approvedBy: reviewer.id, approvedAt: `${today}T09:00:00+07:00`, note: 'Skenario awal: bukti dan target telah diperiksa.' } : {}) } : null,
    });
    if (status !== 'open') {
      next.actions.push({
        id: actionId, issue: id, title: `Perbaiki dan verifikasi ${metric.toLowerCase()}`, pic: owner.id, due,
        status: finished ? 'done' : status === 'blocked' ? 'blocked' : 'doing',
        impactLevel: index % 2 ? 'medium' : 'high', effortLevel: index % 3 ? 'low' : 'high',
        expectedImpact: `Meningkatkan ${metric.toLowerCase()} dari 60% ke minimal 95%.`,
        checklist: ['Verifikasi data awal', 'Laksanakan tindak lanjut bersama PIC', 'Dokumentasikan hasil dan bukti'].map((text, position) => ({ id: `${actionId}-C${position + 1}`, text, done: finished || position === 0 })),
        blocker: status === 'blocked' ? 'Menunggu konfirmasi dan kelengkapan data dari unit terkait.' : '',
        nextStep: finished ? 'Periksa bukti pada evaluasi issue.' : 'Selesaikan checklist berikutnya dan catat hasil pengukuran.', updatedAt,
      });
      next.evaluations.push({ id: evaluationId, issue: id, actual: finished ? 95 : 70,
        observation: finished ? 'Skenario awal: target hasil tercapai.' : 'Skenario awal: perbaikan berjalan, target belum tercapai.',
        evidence: 'Skenario beban data; bukan laporan transaksi operasional.', decision: finished ? 'request' : 'continue',
        nextReview: shiftDay(today, cadence), actor: owner.id, createdAt: updatedAt });
    }
    next.logs.push({ id: `LOG-BOARD-${number}`, issue: id, actor: owner.id, at: createdAt, text: 'Issue skenario awal ditambahkan untuk meninjau navigasi papan dengan banyak data.' });
    counts[status] += 1; index += 1; number += 1;
  }
  validateWorkspaceState(next);
  return next;
}
