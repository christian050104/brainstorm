/**
 * Browser-side API client. Every request goes to the Next.js proxy (/api/...), which forwards it
 * to the Python FastAPI backend together with the session cookie.
 */

export class ApiError extends Error {
  constructor(message, { status = 0, field = null } = {}) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.', { status: 0 });
  }
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/api/auth/login')) {
    window.location.href = '/login';
    throw new ApiError('Sesi login berakhir. Silakan login kembali.', { status: 401 });
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || !data?.ok) {
    throw new ApiError(data?.error || `Server mengembalikan kode ${res.status}.`, { status: res.status, field: data?.field || null });
  }
  return data;
}

/** Run one workspace command, e.g. sendCommand('checklist.toggle', { actionId, checkId, done }). */
export function sendCommand(type, payload = {}) {
  return request('/api/workspace/commands', { method: 'POST', body: { type, payload } });
}

export function fetchWorkspace() {
  return request('/api/workspace');
}

export function fetchRevision() {
  return request('/api/workspace/revision');
}

export function logout() {
  return request('/api/auth/logout', { method: 'POST' });
}

/** Upload one evidence file (raw bytes) to an evaluation. Returns the attachment metadata. */
export async function uploadAttachment({ issueId, evaluationId, file }) {
  const params = new URLSearchParams({ issueId, evaluationId, name: file.name });
  let res;
  try {
    res = await fetch(`/api/attachments?${params}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
  } catch {
    throw new ApiError(`"${file.name}" gagal diunggah: tidak dapat terhubung ke server.`, { status: 0 });
  }
  if (res.status === 401 && typeof window !== 'undefined') {
    window.location.href = '/login';
    throw new ApiError('Sesi login berakhir. Silakan login kembali.', { status: 401 });
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || !data?.ok) {
    throw new ApiError(`"${file.name}": ${data?.error || `gagal diunggah (kode ${res.status}).`}`, { status: res.status, field: 'file' });
  }
  return data.attachment;
}

// --- Automatic reminders (Admin & OM) ---------------------------------------------------------

export function fetchReminderAutomation() {
  return request('/api/reminders/automation');
}

export function fetchReminderRun(runId) {
  return request(`/api/reminders/automation/runs/${encodeURIComponent(runId)}`);
}

export function previewReminderDigest(userId) {
  return request(`/api/reminders/automation/preview?userId=${encodeURIComponent(userId)}`);
}

export function sendReminderTest(userId) {
  return request('/api/reminders/automation/test', { method: 'POST', body: { userId } });
}

export function runReminderToday() {
  return request('/api/reminders/automation/run-today', { method: 'POST' });
}

// --- Data operasional live (KPI dari PraNPC, Collection Mobile, C3MR) ---------------------------

export function fetchKpi() {
  return request('/api/kpi');
}

export function pullKpiNow() {
  return request('/api/kpi/pull', { method: 'POST' });
}
