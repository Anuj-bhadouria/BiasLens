import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2 } from 'lucide-react'
import Navbar from '../components/Navbar'
import AuditDashboard from '../components/AuditDashboard'
import { api } from '../lib/api'

export default function CaseAudit() {
  const { caseId } = useParams()
  const [audit, setAudit] = useState(null)
  const [compliance, setCompliance] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([api.getAudit(caseId), api.getCompliance(caseId)])
      .then(([auditData, complianceData]) => {
        if (!cancelled) {
          setAudit(auditData)
          setCompliance(complianceData)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message)
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [caseId])

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 pb-24 pt-8">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-neutral-400 transition-colors hover:text-white"
        >
          <ArrowLeft size={14} /> All Cases
        </Link>

        {loading && (
          <div className="glass-card flex h-72 flex-col items-center justify-center gap-3 rounded-3xl">
            <Loader2 size={28} className="animate-spin text-amber-400" />
            <p className="font-mono text-xs uppercase tracking-wider text-neutral-400">
              Running Fairlearn, AIF360, SHAP &amp; Debiasing Pipeline…
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-900 bg-red-950/40 p-6 text-sm text-red-300">
            Audit failed: {error}
          </div>
        )}

        {audit && !loading && (
          <AuditDashboard
            audit={audit}
            compliance={compliance}
            showPdfDownload
          />
        )}
      </main>
    </div>
  )
}
