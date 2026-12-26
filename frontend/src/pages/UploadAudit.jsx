import { useRef, useState } from 'react'
import { Loader2, Upload, XCircle } from 'lucide-react'
import Navbar from '../components/Navbar'
import AuditDashboard from '../components/AuditDashboard'
import { api } from '../lib/api'

export default function UploadAudit() {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [config, setConfig] = useState({
    labelCol: '',
    protectedCol: '',
    privilegedVal: '',
    favorableVal: '',
  })
  const [audit, setAudit] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleFile = async (selected) => {
    if (!selected) return
    if (!selected.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a .csv file.')
      return
    }
    setError(null)
    setAudit(null)
    setFile(selected)
    setLoading(true)
    try {
      const meta = await api.previewUpload(selected)
      setPreview(meta)
      setConfig({
        labelCol: meta.suggested_label_col,
        protectedCol: meta.suggested_protected_col,
        privilegedVal: meta.suggested_privileged_val,
        favorableVal: meta.suggested_favorable_val,
      })
    } catch (err) {
      setError(err.message)
      setFile(null)
      setPreview(null)
    } finally {
      setLoading(false)
    }
  }

  const runAudit = async (e) => {
    e.preventDefault()
    if (!file) return
    setError(null)
    setLoading(true)
    try {
      const result = await api.runUploadAudit({
        file,
        labelCol: config.labelCol,
        protectedCol: config.protectedCol,
        privilegedVal: config.privilegedVal,
        favorableVal: config.favorableVal,
        datasetName: file.name,
      })
      setAudit(result)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    setFile(null)
    setPreview(null)
    setAudit(null)
    setError(null)
  }

  return (
    <div className="min-h-screen bg-[#0E110F] text-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 pb-24 pt-12">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#86EFAC]">
              Pre-Deployment Gate
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white">
              Audit your own CSV dataset
            </h1>
            <p className="mt-1 text-sm text-neutral-400">
              Inspect schema, confirm the label &amp; protected group, then run the full
              Fairlearn + AIF360 + SHAP + Debiasing pipeline.
            </p>
          </div>
          {(preview || audit) && (
            <button
              type="button"
              onClick={reset}
              className="rounded-full border border-white/20 px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-neutral-300 hover:bg-white/10"
            >
              Upload Another File
            </button>
          )}
        </div>

        {error && (
          <div className="mb-6 flex items-center gap-2 rounded-2xl border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300">
            <XCircle size={16} /> {error}
          </div>
        )}

        {!preview && !audit && (
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              handleFile(e.dataTransfer.files?.[0])
            }}
            className="hc-card flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-white/15 px-6 py-24 text-center transition-all hover:border-[#22C55E] hover:bg-[#1B221E]"
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            {loading ? (
              <Loader2 size={28} className="animate-spin text-[#22C55E]" />
            ) : (
              <>
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/15">
                  <Upload size={24} className="text-[#86EFAC]" />
                </div>
                <div className="font-display text-lg font-bold text-white">
                  Drop a CSV file here or click to browse
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  Minimum 20 complete rows, binary label &amp; protected column.
                </p>
              </>
            )}
          </div>
        )}

        {preview && !audit && (
          <form onSubmit={runAudit} className="hc-card rounded-3xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-4">
              <div>
                <div className="font-display text-lg font-bold text-white">
                  {preview.filename}
                </div>
                <div className="font-mono text-xs text-neutral-400">
                  {preview.n_rows.toLocaleString()} rows · {preview.columns.length} columns detected
                </div>
              </div>
              <span className="rounded-full border border-[#22C55E]/45 bg-[#22C55E]/15 px-3 py-1 font-mono text-[10px] uppercase text-[#86EFAC]">
                Confirm Audit Config
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  Outcome / Label Column
                </span>
                <select
                  value={config.labelCol}
                  onChange={(e) => setConfig({ ...config, labelCol: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-sm text-white focus:border-[#22C55E] focus:outline-none"
                >
                  {preview.columns.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.dtype}, {c.n_unique} unique)
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  Protected Attribute Column
                </span>
                <select
                  value={config.protectedCol}
                  onChange={(e) => setConfig({ ...config, protectedCol: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-sm text-white focus:border-[#22C55E] focus:outline-none"
                >
                  {preview.columns.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.dtype}, {c.n_unique} unique)
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  Favorable Label Value (equals 1)
                </span>
                <input
                  value={config.favorableVal}
                  onChange={(e) => setConfig({ ...config, favorableVal: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-sm text-white focus:border-[#22C55E] focus:outline-none"
                  required
                />
              </label>

              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  Privileged Group Value (equals 1)
                </span>
                <input
                  value={config.privilegedVal}
                  onChange={(e) => setConfig({ ...config, privilegedVal: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-sm text-white focus:border-[#22C55E] focus:outline-none"
                  required
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#22C55E] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#06120B] transition-colors hover:bg-[#34D399] disabled:opacity-50"
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              Run Full Bias Audit
            </button>
          </form>
        )}

        {audit && <AuditDashboard audit={audit} />}
      </main>
    </div>
  )
}
