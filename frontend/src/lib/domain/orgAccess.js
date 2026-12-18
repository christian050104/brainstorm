// Struktur tim & hak akses: siapa menugaskan siapa, peringatan struktur, dan dampak perubahan atasan/peran.
// Hak akses tidak disetel per orang; semuanya diturunkan dari PERAN + ATASAN LANGSUNG di Manajemen Akun.
import { ISSUE_CREATOR_ROLES, directReports, managerIdsOf } from '@/lib/domain/opsEngine';

/** Ringkasan hak per peran (sama dengan aturan di server). */
export const ROLE_RIGHTS = [
  { role: 'OM', who: 'Operation Manager', rights: ['Membuat issue untuk bawahan langsung', 'Mengelola semua issue & action', 'Menyetujui close', 'Menghapus issue', 'Tarik data & export'] },
  { role: 'SPV', who: 'Koordinator', rights: ['Membuat issue turunan untuk Leader di timnya', 'Mengelola issue miliknya; action ke dirinya / bawahan langsung', 'Memeriksa close issue yang ia buat'] },
  { role: 'Analyst', who: 'Analyst', rights: ['Melihat semua & tarik data / export', 'Menulis catatan di issue mana pun', 'Mengelola issue yang ditugaskan kepadanya'] },
  { role: 'Expert / IT', who: 'Expert, IT', rights: ['Mengelola issue yang ditugaskan kepadanya', 'Action dikerjakan sendiri (tidak punya bawahan)'] },
  { role: 'TL', who: 'Leader', rights: ['Mengerjakan action miliknya: checklist, status, kendala', 'Mengelola issue turunan yang ditugaskan kepadanya'] },
  { role: 'Support', who: 'Admin Support', rights: ['Mengerjakan action miliknya'] },
  { role: 'Admin', who: 'Admin sistem', rights: ['Manajemen akun, peran & atasan', 'Tidak masuk struktur tim operasional'] },
];

const active = (users) => users.filter((u) => u.isActive !== false && u.role !== 'Admin');

/** Calon atasan untuk satu akun: aktif, bukan Admin, bukan dirinya, dan bukan bawahannya (mencegah lingkaran). */
export function managerCandidates(users, userId) {
  const below = new Set();
  if (userId) {
    const queue = [userId];
    while (queue.length) {
      const current = queue.pop();
      for (const u of users) {
        if (!below.has(u.id) && managerIdsOf(u, users).includes(current)) {
          below.add(u.id);
          queue.push(u.id);
        }
      }
    }
  }
  return active(users).filter((u) => u.id !== userId && !below.has(u.id));
}

/** Hal yang perlu dibereskan Admin di struktur tim. */
export function structureWarnings(users) {
  const byId = new Map(users.map((u) => [u.id, u]));
  const out = [];
  for (const u of active(users)) {
    const ids = managerIdsOf(u, users);
    const managers = ids.map((id) => byId.get(id)).filter(Boolean);
    if (!['OM', 'Management'].includes(u.role) && managers.length === 0) {
      out.push({ userId: u.id, text: `${u.name} belum punya atasan, jadi tidak ada yang bisa menugaskannya.` });
    }
    for (const m of managers.filter((m) => m.isActive === false)) {
      out.push({ userId: u.id, text: `Atasan ${u.name} (${m.name}) sudah nonaktif.` });
    }
    if (u.role === 'SPV' && directReports(users, u).length === 0) {
      out.push({ userId: u.id, text: `${u.name} adalah Koordinator tetapi belum punya bawahan.` });
    }
  }
  return out;
}

/**
 * Dampak mengubah peran / atasan seseorang, dihitung sebelum disimpan.
 * Returns kalimat-kalimat yang perlu diketahui Admin (kosong = tidak ada dampak).
 */
export function structureChangeImpact(state, userId, { role, managerIds }) {
  const { users, issues = [], actions = [] } = state;
  const user = users.find((u) => u.id === userId);
  if (!user) return [];
  const name = (id) => users.find((u) => u.id === id)?.name || id;
  const before = managerIdsOf(user, users);
  const after = managerIds;
  const lost = before.filter((id) => !after.includes(id));
  const gained = after.filter((id) => !before.includes(id));
  const out = [];
  if (lost.length) out.push(`${lost.map(name).join(' & ')} tidak bisa lagi menugaskan ${user.name}.`);
  if (gained.length) out.push(`${gained.map(name).join(' & ')} bisa menugaskan ${user.name}.`);
  // Action aktif milik orang ini di issue yang pelaksananya bukan lagi atasannya.
  const stranded = actions.filter((a) => {
    if (a.pic !== userId || a.status === 'done') return false;
    const issue = issues.find((i) => i.id === a.issue);
    return issue && issue.status !== 'closed' && issue.owner !== userId && lost.includes(issue.owner);
  });
  if (stranded.length) {
    out.push(`${user.name} masih punya ${stranded.length} action aktif di issue ${[...new Set(stranded.map((a) => name(issues.find((i) => i.id === a.issue).owner)))].join(' & ')} (${stranded.map((a) => a.id).join(', ')}). Action tetap jalan; pindahkan PIC-nya jika perlu.`);
  }
  if (role !== user.role) {
    if (ISSUE_CREATOR_ROLES.includes(user.role) && !ISSUE_CREATOR_ROLES.includes(role)) {
      out.push(`${user.name} tidak bisa lagi membuat issue baru (peran ${role}). Issue yang sudah ada tetap.`);
    }
    if (!ISSUE_CREATOR_ROLES.includes(user.role) && ISSUE_CREATOR_ROLES.includes(role)) {
      out.push(`${user.name} bisa membuat issue untuk bawahan langsungnya (peran ${role}).`);
    }
  }
  return out;
}
