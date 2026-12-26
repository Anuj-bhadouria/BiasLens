import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BarChart3,
  FileSearch,
  Layers,
  ScanText,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import { api } from '../lib/api'
import { scoreColor } from '../components/FairRankGauge'

const PILLARS = [
  {
    icon: BarChart3,
    title: 'Dual-Library Fairness',
    desc: 'Every metric is computed on a held-out test split via Fairlearn MetricFrame and cross-checked with IBM AIF360.',
  },
  {
    icon: Layers,
    title: '3-Stage Debiasing Lab',
    desc: 'Compare AIF360 Reweighing, Fairlearn ExponentiatedGradient, and ThresholdOptimizer side-by-side with accuracy tradeoffs.',
  },
  {
    icon: FileSearch,
    title: 'SHAP & Counterfactuals',
    desc: 'Pinpoint proxy features with SHAP + mutual information and prove discrimination with flipped test-set records.',
  },
  {
    icon: ShieldCheck,
    title: 'Deterministic Compliance',
    desc: 'Rule-based EU AI Act & US EEOC 4/5ths checks with one-click downloadable ReportLab PDF audit reports.',
  },
]

export default function Home() {
  const [cases, setCases] = useState([])
  const [apiOnline, setApiOnline] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    api
      .health()
      .then(() => {
        if (!cancelled) setApiOnline(true)
      })
      .catch(() => {
        if (!cancelled) setApiOnline(false)
      })

    api
      .listCases()
      .then((data) => {
        if (!cancelled) {
          setCases(data.cases)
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
  }, [])

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <Navbar status={apiOnline} />

      <main className="mx-auto max-w-7xl px-6 pb-24 pt-16">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-transparent px-8 py-16 text-center md:py-24">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 65% 50% at 50% 0%, rgba(251,191,36,0.09), transparent 70%)',
            }}
          />
          <div className="relative z-10 mx-auto max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-400">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              Real Libraries · Zero Black-Box Handwaving
            </span>
            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl">
              Every AI that decides{' '}
              <span className="text-amber-400">about people</span> deserves a real
              audit.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-neutral-400">
              Measure hidden unfairness with Fairlearn &amp; IBM AIF360, expose proxy
              bias with SHAP, test counterfactual flips, benchmark debiasing
              algorithms, and export EU AI Act / EEOC PDF reports.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to="/audit/compas"
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-black transition-colors hover:bg-amber-400"
              >
                Explore COMPAS Audit <ArrowRight size={14} />
              </Link>
              <Link
                to="/upload"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-white/10"
              >
                <Upload size={14} /> Upload CSV
              </Link>
              <Link
                to="/text"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-white/10"
              >
                <ScanText size={14} /> Text Bias
              </Link>
            </div>
          </div>
        </section>

        {/* Documented Cases */}
        <section id="cases" className="mt-20">
          <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-400">
                Benchmark Case Files
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white">
                Real systems. Real bias. Measured.
              </h2>
            </div>
            <p className="text-xs text-neutral-500">
              Live FairRank scores computed on stratified held-out test sets
            </p>
          </div>

          {error && (
            <div className="rounded-2xl border border-red-900/70 bg-red-950/40 p-5 text-sm text-red-300">
              Could not reach the BiasLens backend API ({error}). Make sure uvicorn is
              running on <code className="rounded bg-black/40 px-1.5 py-0.5">http://127.0.0.1:8000</code>.
            </div>
          )}

          {loading ? (
            <div className="grid gap-4 md:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="glass-card h-56 animate-pulse rounded-3xl p-6"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {cases.map((c, idx) => {
                const color = scoreColor(c.fairrank_score)
                return (
                  <motion.div
                    key={c.id}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.08, duration: 0.45 }}
                  >
                    <Link
                      to={`/audit/${c.id}`}
                      className="glass-card group flex h-full flex-col justify-between rounded-3xl p-6 transition-all hover:border-white/25 hover:bg-white/[0.06]"
                    >
                      <div>
                        <div className="mb-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-neutral-500">
                          <span>{c.tag}</span>
                          <span>{c.year}</span>
                        </div>
                        <h3 className="font-display text-xl font-extrabold text-white">
                          {c.name}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                          {c.description}
                        </p>
                      </div>

                      <div className="mt-6 flex items-center justify-between border-t border-white/[0.06] pt-4">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider"
                            style={{
                              color,
                              borderColor: `${color}44`,
                              backgroundColor: `${color}14`,
                            }}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            FairRank {c.fairrank_score}
                          </span>
                          <span className="font-mono text-[10px] text-neutral-500">
                            {c.n_samples.toLocaleString()} rows
                          </span>
                        </div>
                        <ArrowRight
                          size={15}
                          className="text-neutral-500 transition-transform group-hover:translate-x-1 group-hover:text-white"
                        />
                      </div>
                    </Link>
                  </motion.div>
                )
              })}
            </div>
          )}
        </section>

        {/* Pillars */}
        <section className="mt-20 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((p) => (
            <div key={p.title} className="glass-card rounded-3xl p-6">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/20 bg-amber-400/10">
                <p.icon size={18} className="text-amber-400" />
              </div>
              <h3 className="font-display text-base font-bold text-white">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-400">{p.desc}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  )
}
