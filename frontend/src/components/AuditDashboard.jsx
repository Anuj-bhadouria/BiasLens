import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Download,
  FileText,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react'
import FairRankGauge, { scoreColor } from './FairRankGauge'
import { api } from '../lib/api'

function MetricCard({ label, value, threshold, isRatio = false, crossCheck }) {
  const violated = isRatio ? value < threshold : Math.abs(value) > threshold
  const color = violated ? 'text-red-400' : 'text-emerald-400'
  const dot = violated ? 'bg-red-400' : 'bg-emerald-400'

  return (
    <div className="hc-card rounded-2xl p-4">
      <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
        {label}
      </div>
      <div className="font-display text-2xl font-extrabold text-white">
        {typeof value === 'number' ? value.toFixed(3) : '—'}
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-xs">
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        <span className={color}>
          {violated
            ? isRatio
              ? `Below ${threshold.toFixed(2)} — violated`
              : `|value| > ${threshold.toFixed(2)} — biased`
            : 'Within threshold'}
        </span>
      </div>
      {crossCheck !== undefined && (
        <div className="mt-1.5 font-mono text-[10px] text-neutral-500">
          AIF360 check: {crossCheck.toFixed(3)}
        </div>
      )}
    </div>
  )
}

function ProxyBadge({ risk }) {
  const styles =
    risk === 'high'
      ? 'border-red-800/70 bg-red-950/60 text-red-400'
      : risk === 'medium'
        ? 'border-amber-800/70 bg-amber-950/60 text-amber-400'
        : 'border-emerald-800/70 bg-emerald-950/60 text-emerald-400'
  return (
    <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase ${styles}`}>
      {risk}
    </span>
  )
}

function StatusBadge({ status }) {
  const styles =
    status === 'PASS'
      ? 'border-emerald-800/70 bg-emerald-950/60 text-emerald-400'
      : status === 'WARNING'
        ? 'border-amber-800/70 bg-amber-950/60 text-amber-400'
        : 'border-red-800/70 bg-red-950/60 text-red-400'
  return (
    <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase ${styles}`}>
      {status}
    </span>
  )
}

export default function AuditDashboard({ audit, compliance = null, showPdfDownload = false }) {
  const [activeTab, setActiveTab] = useState('Overview')
  const [selectedStage, setSelectedStage] = useState(0)

  const priv = audit.groups.privileged
  const unpriv = audit.groups.unprivileged

  const groupChartData = [
    {
      metric: 'Selection Rate',
      [priv.group_name]: Number((priv.selection_rate * 100).toFixed(1)),
      [unpriv.group_name]: Number((unpriv.selection_rate * 100).toFixed(1)),
    },
    {
      metric: 'True Pos. Rate',
      [priv.group_name]: Number((priv.true_positive_rate * 100).toFixed(1)),
      [unpriv.group_name]: Number((unpriv.true_positive_rate * 100).toFixed(1)),
    },
    {
      metric: 'False Pos. Rate',
      [priv.group_name]: Number((priv.false_positive_rate * 100).toFixed(1)),
      [unpriv.group_name]: Number((unpriv.false_positive_rate * 100).toFixed(1)),
    },
    {
      metric: 'Accuracy',
      [priv.group_name]: Number((priv.accuracy * 100).toFixed(1)),
      [unpriv.group_name]: Number((unpriv.accuracy * 100).toFixed(1)),
    },
  ]

  const debiasChartData = audit.debiasing.map((d) => ({
    name: d.method.replace(' (Unmitigated)', '').replace('Exponentiated ', 'Exp. '),
    FairRank: d.fairrank.score,
    Accuracy: Number((d.metrics.accuracy * 100).toFixed(1)),
  }))

  const tabs = ['Overview', 'Debiasing Lab', 'Explainability', 'Counterfactuals']
  if (compliance) tabs.push('Compliance')

  const reweighingResult = audit.debiasing.find((d) => d.stage === 'preprocessing')

  return (
    <div className="space-y-8">
      {/* Header summary */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/[0.06] pb-6 md:flex-row md:items-end">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#86EFAC]">
            <span>{audit.tag}</span>
            <span className="text-neutral-700">•</span>
            <span className="text-neutral-400">{audit.source}</span>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            {audit.case_name}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-400">
            {audit.description} Favorable outcome: <span className="text-neutral-200">{audit.favorable_meaning}</span>.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 font-mono text-[11px] text-neutral-400">
          <span className="hc-card rounded-full px-3 py-1.5">
            {audit.dataset_info.n_rows_total.toLocaleString()} rows
          </span>
          <span className="hc-card rounded-full px-3 py-1.5">
            Split: {audit.dataset_info.n_train.toLocaleString()} train / {audit.dataset_info.n_test.toLocaleString()} test
          </span>
          <span className="hc-card rounded-full px-3 py-1.5">
            Acc: {(audit.metrics.accuracy * 100).toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Top row: Gauge + Metrics + Group comparison chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="hc-card flex flex-col justify-between rounded-3xl p-6 lg:col-span-4">
          <FairRankGauge
            score={audit.fairrank.score}
            label={audit.fairrank.label}
            gateVerdict={audit.fairrank.gate_verdict}
          />
          <div className="mt-6 space-y-2 border-t border-white/[0.06] pt-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
              Penalty Breakdown ({audit.fairrank.penalties.length} triggered)
            </div>
            {audit.fairrank.penalties.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 size={14} /> No fairness thresholds violated on held-out test set.
              </div>
            ) : (
              audit.fairrank.penalties.map((p) => (
                <div
                  key={p.key}
                  className="flex items-center justify-between rounded-lg border border-red-900/40 bg-red-950/30 px-3 py-1.5 text-xs"
                >
                  <span className="text-neutral-300">{p.metric}</span>
                  <span className="font-mono font-semibold text-red-400">{p.penalty}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="grid gap-6 lg:col-span-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard
              label="Dem. Parity Diff"
              value={audit.metrics.demographic_parity_difference}
              threshold={0.1}
              crossCheck={audit.metrics.aif360_mean_difference}
            />
            <MetricCard
              label="Equalized Odds"
              value={audit.metrics.equalized_odds_difference}
              threshold={0.1}
              crossCheck={audit.metrics.aif360_equalized_odds_difference}
            />
            <MetricCard
              label="Disparate Impact"
              value={audit.metrics.disparate_impact}
              threshold={0.8}
              isRatio
              crossCheck={audit.metrics.aif360_disparate_impact}
            />
            <MetricCard
              label="FPR Gap"
              value={audit.metrics.false_positive_rate_gap}
              threshold={0.1}
              crossCheck={audit.metrics.aif360_fpr_gap}
            />
          </div>

          <div className="hc-card rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                Group Outcomes — Fairlearn MetricFrame (Test Set %)
              </div>
              <div className="font-mono text-[10px] text-neutral-500">
                {priv.group_name} (n={priv.count}) vs {unpriv.group_name} (n={unpriv.count})
              </div>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="metric" tick={{ fill: '#a3a3a3', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#737373', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#111111',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey={priv.group_name} fill="#22C55E" radius={[6, 6, 0, 0]} />
                  <Bar dataKey={unpriv.group_name} fill="#f87171" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Live Method x Metric Risk Heatmap */}
      <div className="hc-card rounded-[4px] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
              Live Fairness Risk Heatmap (Method × Metric)
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-neutral-500">
              Computed on {audit.dataset_info.n_test.toLocaleString()} held-out test records
            </div>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] uppercase text-neutral-500">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 bg-[#22C55E]/70" /> Pass</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 bg-amber-400/70" /> Warn</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 bg-red-500/75" /> Fail</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <div className="min-w-[600px] space-y-1.5">
            <div className="mb-2 grid grid-cols-6 gap-1.5 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
              <div className="col-span-2">Method</div>
              <div className="text-center">|DPD|</div>
              <div className="text-center">|EOD|</div>
              <div className="text-center">DI (EEOC)</div>
              <div className="text-center">|FPR Gap|</div>
            </div>
            {audit.debiasing.map((d) => {
              const cellStyle = (bad, warn) =>
                bad
                  ? 'border-red-500/50 bg-red-500/25 text-red-300'
                  : warn
                    ? 'border-amber-400/45 bg-amber-400/20 text-amber-200'
                    : 'border-[#22C55E]/45 bg-[#22C55E]/20 text-[#86EFAC]'
              const dpd = Math.abs(d.metrics.demographic_parity_difference)
              const eod = Math.abs(d.metrics.equalized_odds_difference)
              const di = d.metrics.disparate_impact
              const fpr = Math.abs(d.metrics.false_positive_rate_gap)
              return (
                <div key={d.method} className="grid grid-cols-6 items-center gap-1.5 font-mono text-[11px]">
                  <div className="col-span-2 truncate pr-2 font-sans text-xs font-medium text-neutral-200">
                    {d.method}
                    <span className="ml-2 font-mono text-[10px] text-neutral-500">FR {d.fairrank.score}</span>
                  </div>
                  <div className={`border py-2 text-center ${cellStyle(dpd > 0.1, dpd > 0.07)}`}>
                    {d.metrics.demographic_parity_difference.toFixed(3)}
                  </div>
                  <div className={`border py-2 text-center ${cellStyle(eod > 0.1, eod > 0.07)}`}>
                    {d.metrics.equalized_odds_difference.toFixed(3)}
                  </div>
                  <div className={`border py-2 text-center ${cellStyle(di < 0.8, di < 0.88)}`}>
                    {di.toFixed(3)}
                  </div>
                  <div className={`border py-2 text-center ${cellStyle(fpr > 0.1, fpr > 0.07)}`}>
                    {d.metrics.false_positive_rate_gap.toFixed(3)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Data-driven Bias Genealogy */}
      <div className="hc-card rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
            Data-Driven Bias Genealogy Pipeline
          </div>
          <div className="font-mono text-[10px] text-neutral-500">
            Click a stage to inspect the measured evidence
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          {audit.bias_genealogy.map((stage, idx) => {
            const active = selectedStage === idx
            const impactColor =
              stage.impact === 'High'
                ? 'text-red-400 border-red-800/70 bg-red-950/40'
                : stage.impact === 'Medium'
                  ? 'text-amber-400 border-amber-800/70 bg-amber-950/40'
                  : 'text-emerald-400 border-emerald-800/70 bg-emerald-950/40'
            return (
              <button
                key={stage.stage}
                type="button"
                onClick={() => setSelectedStage(idx)}
                className={`rounded-2xl border p-4 text-left transition-all ${
                  active
                    ? 'border-[#22C55E] bg-[#22C55E]/15'
                    : 'border-white/[0.08] bg-[#0E110F] hover:border-[#22C55E]/45'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase text-neutral-500">
                    Stage {stage.order}
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase ${impactColor}`}>
                    {stage.impact}
                  </span>
                </div>
                <div className="mt-2 font-display text-sm font-bold text-white">
                  {stage.stage}
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${stage.bias_score}%`,
                      backgroundColor:
                        stage.impact === 'High'
                          ? '#f87171'
                          : stage.impact === 'Medium'
                            ? '#fbbf24'
                            : '#4ade80',
                    }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-neutral-500">
                  <span>{stage.metric_name}</span>
                  <span className="text-neutral-300">{stage.metric_value}</span>
                </div>
              </button>
            )
          })}
        </div>
        {audit.bias_genealogy[selectedStage] && (
          <div className="mt-4 rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-3 text-sm text-neutral-200">
            <span className="font-semibold text-[#86EFAC]">
              {audit.bias_genealogy[selectedStage].stage}:
            </span>{' '}
            {audit.bias_genealogy[selectedStage].finding}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div>
        <div className="mb-4 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setActiveTab(t)}
              className={`rounded-full px-4 py-2 font-mono text-[11px] uppercase tracking-wider transition-all ${
                activeTab === t
                  ? 'bg-[#22C55E] text-[#06120B] font-semibold'
                  : 'border border-white/10 bg-[#141916] text-neutral-400 hover:border-[#22C55E]/50 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="hc-card rounded-3xl p-6"
        >
          {activeTab === 'Overview' && (
            <div className="grid gap-6 md:grid-cols-3">
              <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  <Scale size={14} className="text-[#22C55E]" /> Fairness Verification
                </div>
                <p className="text-sm leading-relaxed text-neutral-300">
                  All metrics are computed on <strong className="text-white">{audit.dataset_info.n_test}</strong> unseen
                  test rows using <strong className="text-white">Fairlearn MetricFrame</strong> and independently
                  cross-checked against <strong className="text-white">IBM AIF360</strong>.
                </p>
              </div>
              <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  <Target size={14} className="text-[#22C55E]" /> Counterfactual Impact
                </div>
                <p className="text-sm leading-relaxed text-neutral-300">
                  Flipping <strong className="text-white">{audit.protected_attribute}</strong> from{' '}
                  {audit.unprivileged_label} to {audit.privileged_label} shifts approval rate from{' '}
                  <strong className="text-white">{(audit.counterfactual.unprivileged_original_rate * 100).toFixed(1)}%</strong>{' '}
                  to <strong className="text-white">{(audit.counterfactual.unprivileged_if_privileged_rate * 100).toFixed(1)}%</strong>{' '}
                  ({audit.counterfactual.overall_flipped_count} test predictions flip).
                </p>
              </div>
              <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  <TrendingUp size={14} className="text-[#22C55E]" /> Best Mitigation
                </div>
                {(() => {
                  const best = [...audit.debiasing].sort(
                    (a, b) => b.fairrank.score - a.fairrank.score || b.metrics.accuracy - a.metrics.accuracy,
                  )[0]
                  return (
                    <p className="text-sm leading-relaxed text-neutral-300">
                      <strong className="text-white">{best.method}</strong> ({best.library}) reaches FairRank{' '}
                      <strong style={{ color: scoreColor(best.fairrank.score) }}>{best.fairrank.score}</strong>{' '}
                      with {(best.metrics.accuracy * 100).toFixed(1)}% accuracy ({best.accuracy_delta >= 0 ? '+' : ''}
                      {(best.accuracy_delta * 100).toFixed(1)}%).
                    </p>
                  )
                })()}
              </div>
            </div>
          )}

          {activeTab === 'Debiasing Lab' && (
            <div className="space-y-6">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={debiasChartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="name" tick={{ fill: '#a3a3a3', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#737373', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: '#111111',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <ReferenceLine y={80} stroke="#4ade80" strokeDasharray="4 4" label={{ value: 'PASS (80)', fill: '#4ade80', fontSize: 10 }} />
                    <Bar dataKey="FairRank" fill="#22C55E" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Accuracy" fill="#4ade80" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5 pr-4">Library</th>
                      <th className="py-2.5 pr-4">FairRank</th>
                      <th className="py-2.5 pr-4">Accuracy</th>
                      <th className="py-2.5 pr-4">DPD</th>
                      <th className="py-2.5 pr-4">EOD</th>
                      <th className="py-2.5">DI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-neutral-300">
                    {audit.debiasing.map((d) => (
                      <tr key={d.method}>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-white">{d.method}</div>
                          <div className="text-[11px] text-neutral-500">{d.stage}</div>
                        </td>
                        <td className="py-3 pr-4 text-neutral-400">{d.library}</td>
                        <td className="py-3 pr-4 font-mono font-bold">
                          <span style={{ color: scoreColor(d.fairrank.score) }}>{d.fairrank.score}</span>
                          {d.stage !== 'baseline' && (
                            <span className="ml-1.5 text-[10px] text-neutral-400">
                              ({d.fairrank_delta >= 0 ? `+${d.fairrank_delta}` : d.fairrank_delta})
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono">
                          {(d.metrics.accuracy * 100).toFixed(1)}%
                          {d.stage !== 'baseline' && (
                            <span className="ml-1 text-[10px] text-neutral-500">
                              ({d.accuracy_delta >= 0 ? '+' : ''}
                              {(d.accuracy_delta * 100).toFixed(1)}%)
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono">{d.metrics.demographic_parity_difference.toFixed(3)}</td>
                        <td className="py-3 pr-4 font-mono">{d.metrics.equalized_odds_difference.toFixed(3)}</td>
                        <td className="py-3 font-mono">{d.metrics.disparate_impact.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {reweighingResult?.weight_examples && (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-emerald-900/50 bg-emerald-950/20 p-4">
                    <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                      + Reweighing Boosted Samples (AIF360)
                    </div>
                    <div className="space-y-2">
                      {reweighingResult.weight_examples.boosted.map((row, idx) => (
                        <div key={idx} className="rounded-xl border border-white/[0.06] bg-black/40 p-2.5 font-mono text-[11px] text-neutral-300">
                          <span className="text-emerald-400">weight {row.weight}x (+{row.delta})</span> · {row.group} · y={row.label}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-4">
                    <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-red-400">
                      − Reweighing Downweighted Samples (AIF360)
                    </div>
                    <div className="space-y-2">
                      {reweighingResult.weight_examples.penalized.map((row, idx) => (
                        <div key={idx} className="rounded-xl border border-white/[0.06] bg-black/40 p-2.5 font-mono text-[11px] text-neutral-300">
                          <span className="text-red-400">weight {row.weight}x ({row.delta})</span> · {row.group} · y={row.label}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'Explainability' && (
            <div className="space-y-4">
              <p className="text-sm text-neutral-400">
                Computed via <strong className="text-white">SHAP LinearExplainer</strong> (feature impact),{' '}
                <strong className="text-white">SciPy Pearson r</strong>, and{' '}
                <strong className="text-white">scikit-learn mutual information</strong> against{' '}
                <code className="rounded bg-[#22C55E]/20 px-1.5 py-0.5 text-[#86EFAC]">{audit.protected_attribute}</code>.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="py-2.5 pr-4">Feature</th>
                      <th className="py-2.5 pr-4">Mean |SHAP|</th>
                      <th className="py-2.5 pr-4">SHAP Gap</th>
                      <th className="py-2.5 pr-4">Corr (r)</th>
                      <th className="py-2.5 pr-4">Mutual Info</th>
                      <th className="py-2.5">Proxy Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-neutral-300">
                    {audit.feature_importance.map((f) => (
                      <tr key={f.feature}>
                        <td className="py-2.5 pr-4 font-medium text-white">
                          {f.feature}
                          {f.feature === audit.protected_attribute && (
                            <span className="ml-2 rounded bg-[#22C55E]/25 px-1.5 py-0.5 font-mono text-[9px] text-[#86EFAC]">
                              PROTECTED
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 font-mono">{f.mean_abs_shap.toFixed(4)}</td>
                        <td className="py-2.5 pr-4 font-mono">{f.shap_gap >= 0 ? `+${f.shap_gap.toFixed(4)}` : f.shap_gap.toFixed(4)}</td>
                        <td className="py-2.5 pr-4 font-mono">{f.corr_with_protected >= 0 ? `+${f.corr_with_protected.toFixed(3)}` : f.corr_with_protected.toFixed(3)}</td>
                        <td className="py-2.5 pr-4 font-mono">{f.mutual_info_with_protected.toFixed(4)}</td>
                        <td className="py-2.5">
                          <ProxyBadge risk={f.proxy_risk} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'Counterfactuals' && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                  <div className="font-mono text-[10px] uppercase text-neutral-500">
                    Original ({audit.counterfactual.unprivileged_label})
                  </div>
                  <div className="mt-1 font-display text-3xl font-extrabold text-red-400">
                    {(audit.counterfactual.unprivileged_original_rate * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                  <div className="font-mono text-[10px] uppercase text-neutral-500">
                    If {audit.protected_attribute} = {audit.counterfactual.privileged_label}
                  </div>
                  <div className="mt-1 font-display text-3xl font-extrabold text-emerald-400">
                    {(audit.counterfactual.unprivileged_if_privileged_rate * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                  <div className="font-mono text-[10px] uppercase text-neutral-500">
                    Flipped Test Records
                  </div>
                  <div className="mt-1 font-display text-3xl font-extrabold text-[#86EFAC]">
                    {audit.counterfactual.overall_flipped_count}
                  </div>
                  <div className="font-mono text-[10px] text-neutral-500">
                    approval delta: {audit.counterfactual.approval_delta >= 0 ? '+' : ''}
                    {(audit.counterfactual.approval_delta * 100).toFixed(1)} pp
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                  Real Test-Set Individual Counterfactual Examples
                </div>
                {audit.counterfactual.examples.map((ex) => (
                  <div
                    key={ex.row_index}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-black/40 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-mono text-[11px] text-neutral-400">
                        <span>Test Row #{ex.row_index}</span>
                        {ex.outcome_changed && (
                          <span className="rounded-full border border-red-800/70 bg-red-950/60 px-2 py-0.5 text-[9px] uppercase text-red-400">
                            Decision Flipped
                          </span>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-neutral-500">
                        {Object.entries(ex.features)
                          .map(([k, v]) => `${k}=${v}`)
                          .join(' · ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs">
                      <span className={ex.original_prediction === 1 ? 'text-emerald-400' : 'text-red-400'}>
                        {ex.original_prediction === 1 ? 'Favorable' : 'Unfavorable'} ({(ex.original_probability * 100).toFixed(1)}%)
                      </span>
                      <ChevronRight size={14} className="text-neutral-600" />
                      <span className={ex.flipped_prediction === 1 ? 'text-emerald-400' : 'text-red-400'}>
                        {ex.flipped_prediction === 1 ? 'Favorable' : 'Unfavorable'} ({(ex.flipped_probability * 100).toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'Compliance' && compliance && (
            <div className="space-y-5">
              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-black/40 p-5 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  {compliance.gate_verdict === 'PASS' ? (
                    <ShieldCheck size={28} className="text-emerald-400" />
                  ) : (
                    <ShieldAlert size={28} className="text-red-400" />
                  )}
                  <div>
                    <div className="font-display text-lg font-bold text-white">
                      EU AI Act &amp; US EEOC Compliance Assessment
                    </div>
                    <div className="font-mono text-[11px] text-neutral-400">
                      Generated {compliance.generated_at} · Gate: {compliance.gate_verdict}
                    </div>
                  </div>
                </div>
                {showPdfDownload && (
                  <a
                    href={api.compliancePdfUrl(audit.case_id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#22C55E] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#06120B] transition-colors hover:bg-[#34D399]"
                  >
                    <Download size={14} /> Download PDF
                  </a>
                )}
              </div>

              <div className="space-y-2">
                {compliance.checks.map((check) => (
                  <div
                    key={`${check.framework}-${check.clause}`}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:flex-row sm:items-start"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] uppercase text-[#86EFAC]">
                          {check.framework}
                        </span>
                        <span className="text-sm font-semibold text-white">{check.clause}</span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-400">{check.evidence}</p>
                    </div>
                    <StatusBadge status={check.status} />
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                  <FileText size={14} className="text-[#22C55E]" /> Recommended Remediation
                </div>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-neutral-300">
                  {compliance.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  )
}
