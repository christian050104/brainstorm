/** Rules for evidence files, mirrored from backend/app/services/attachment_service.py. */

export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;
export const MAX_EVIDENCE_FILES = 10;
export const EVIDENCE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.xlsx', '.xls', '.csv', '.docx', '.doc', '.pptx', '.txt'];
export const EVIDENCE_ACCEPT = EVIDENCE_EXTENSIONS.join(',');
export const EVIDENCE_ACCEPT_LABEL = 'Foto (JPG/PNG/WEBP), PDF, Excel, CSV, Word, PowerPoint, TXT · maks. 10 MB per file';

export function fileExtension(name = '') {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

/** Returns an error message, or '' when the file can be uploaded. */
export function validateEvidenceFile(file) {
  if (!file) return 'File tidak valid.';
  if (!EVIDENCE_EXTENSIONS.includes(fileExtension(file.name))) {
    return `"${file.name}": jenis file tidak didukung. Gunakan ${EVIDENCE_ACCEPT_LABEL}.`;
  }
  if (!file.size) return `"${file.name}": file kosong.`;
  if (file.size > MAX_EVIDENCE_BYTES) return `"${file.name}": ukuran ${formatBytes(file.size)} melebihi batas 10 MB.`;
  return '';
}

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function isImageAttachment(att) {
  return /^image\//.test(att?.mimeType || '');
}

export function getEvaluationAttachments(state, evaluationId) {
  return (state.attachments || []).filter((a) => a.evaluation === evaluationId);
}

/**
 * PIC of any action on the issue, or someone who manages it, may add evidence while it is not closed.
 * The issue's reviewer (who verifies the close) never adds or removes evidence: separation of duties.
 */
export function canAddEvidence(state, issue, actor, canManage) {
  if (!issue || issue.status === 'closed' || !actor) return false;
  if (issue.reviewer === actor.id) return false;
  return canManage || state.actions.some((a) => a.issue === issue.id && a.pic === actor.id);
}

export function canDeleteEvidence(issue, attachment, actor, canManage) {
  if (!issue || issue.status === 'closed' || !actor) return false;
  if (issue.reviewer === actor.id) return false;
  return canManage || attachment.uploadedBy === actor.id;
}
