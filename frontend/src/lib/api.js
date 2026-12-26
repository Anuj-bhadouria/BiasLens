/**
 * Single typed-style API client for BiasLens v2.
 * Uses VITE_API_URL in production and falls back to '/api' (Vite dev proxy).
 */

export const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options)
  if (!res.ok) {
    let message = `HTTP ${res.status}`
    try {
      const body = await res.json()
      if (body?.detail) {
        message = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
      }
    } catch {
      // Keep HTTP status message
    }
    throw new Error(message)
  }
  return res.json()
}

export const api = {
  health: () => request('/health'),
  listCases: () => request('/cases'),
  getAudit: (caseId) => request(`/audit/${encodeURIComponent(caseId)}`),
  getCompliance: (caseId) => request(`/compliance/${encodeURIComponent(caseId)}`),
  compliancePdfUrl: (caseId) => `${API_BASE}/compliance/${encodeURIComponent(caseId)}/pdf`,
  previewUpload: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return request('/audit/upload/preview', { method: 'POST', body: fd })
  },
  runUploadAudit: ({ file, labelCol, protectedCol, privilegedVal, favorableVal, datasetName }) => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('label_col', labelCol)
    fd.append('protected_col', protectedCol)
    fd.append('privileged_val', privilegedVal)
    fd.append('favorable_val', favorableVal)
    fd.append('dataset_name', datasetName || file.name)
    return request('/audit/upload', { method: 'POST', body: fd })
  },
  analyzeText: (text) =>
    request('/text-bias', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    }),
}
