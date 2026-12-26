import { useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, ScanText } from 'lucide-react'
import Navbar from '../components/Navbar'
import { api } from '../lib/api'

const SAMPLES = [
  'We are looking for a young, aggressive salesman to dominate our territory. Must be a digital native rockstar.',
  'Seeking a strong chairman to lead our board. Native English speaker preferred who fits our company culture.',
  'We welcome qualified applicants from all backgrounds to apply. Compensation is commensurate with experience.',
]

function HighlightedText({ text, tokens }) {
  if (!tokens?.length) {
    return <p className="text-sm leading-relaxed text-neutral-300">{text}</p>
  }
  const sorted = [...tokens].sort((a, b) => a.start - b.start)
  const parts = []
  let cursor = 0
  for (const tok of sorted) {
    if (tok.start < cursor) continue
    if (tok.start > cursor) {
      parts.push(<span key={`t-${cursor}`}>{text.slice(cursor, tok.start)}</span>)
    }
    parts.push(
      <mark
        key={`m-${tok.start}`}
        title={tok.reason}
        className="rounded bg-red-500/25 px-1 text-red-300 underline decoration-red-400/60"
      >
        {text.slice(tok.start, tok.end)}
      </mark>,
    )
    cursor = tok.end
  }
  if (cursor < text.length) {
    parts.push(<span key={`t-${cursor}`}>{text.slice(cursor)}</span>)
  }
  return <p className="text-sm leading-relaxed text-neutral-300">{parts}</p>
}

export default function TextBias() {
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const analyze = async () => {
    if (!text.trim()) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const data = await api.analyzeText(text)
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0E110F] text-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 pb-24 pt-12">
        <div className="mb-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#86EFAC]">
            NLP Bias Detection
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white">
            Analyze text for biased language
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            Uses HuggingFace DistilBERT + leave-one-out token attribution when enabled,
            or transparently falls back to a word-boundary bias lexicon offline.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="hc-card rounded-3xl p-6">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={8}
                placeholder="Paste a job posting, policy document, or article…"
                className="w-full rounded-2xl border border-white/10 bg-[#0E110F] p-4 text-sm leading-relaxed text-neutral-200 placeholder-neutral-600 focus:border-[#22C55E] focus:outline-none"
              />
              <button
                type="button"
                onClick={analyze}
                disabled={loading || !text.trim()}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#22C55E] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#06120B] transition-colors hover:bg-[#34D399] disabled:opacity-40"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <ScanText size={14} />}
                {loading ? 'Analyzing…' : 'Analyze Text'}
              </button>
            </div>

            <div className="hc-card rounded-3xl p-5">
              <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                Try a sample
              </div>
              <div className="space-y-2">
                {SAMPLES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setText(s)}
                    className="w-full rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-left text-xs text-neutral-400 transition-colors hover:border-white/20 hover:text-neutral-200"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 rounded-2xl border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">
                <AlertCircle size={16} /> {error}
              </div>
            )}

            {!result && !error && (
              <div className="hc-card flex h-72 flex-col items-center justify-center gap-2 rounded-3xl text-neutral-600">
                <ScanText size={28} />
                <p className="text-sm">Analysis results will appear here.</p>
              </div>
            )}

            {result && (
              <>
                <div className="hc-card rounded-3xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs uppercase ${
                        result.is_biased
                          ? 'border-red-800 bg-red-950/60 text-red-400'
                          : 'border-emerald-800 bg-emerald-950/60 text-emerald-400'
                      }`}
                    >
                      {result.is_biased ? 'Biased Detected' : 'Clean / Neutral'}
                    </span>
                    <span className="font-display text-3xl font-extrabold text-white">
                      {Math.round(result.bias_score * 100)}%
                    </span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${result.bias_score * 100}%`,
                        backgroundColor:
                          result.bias_score >= 0.65
                            ? '#f87171'
                            : result.bias_score >= 0.4
                              ? '#fbbf24'
                              : '#4ade80',
                      }}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] text-neutral-500">
                    <span className="rounded border border-white/10 px-2 py-0.5">
                      method: {result.method}
                    </span>
                    <span className="rounded border border-white/10 px-2 py-0.5">
                      model: {result.model_name}
                    </span>
                  </div>
                </div>

                <div className="hc-card rounded-3xl p-6">
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    Annotated Original
                  </div>
                  <HighlightedText text={text} tokens={result.flagged_tokens} />
                  {result.flagged_tokens.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {result.flagged_tokens.map((t) => (
                        <span
                          key={`${t.word}-${t.start}`}
                          title={t.reason}
                          className="rounded-full border border-red-900 bg-red-950/50 px-2.5 py-0.5 font-mono text-[10px] text-red-300"
                        >
                          {t.word} ({Math.round(t.score * 100)}%)
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="hc-card rounded-3xl border-l-2 border-l-emerald-500 p-6">
                  <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                    <CheckCircle2 size={14} /> Suggested Neutral Rewrite
                  </div>
                  <p className="text-sm leading-relaxed text-neutral-200">
                    {result.debiased_text}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
