import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion, AnimatePresence } from 'framer-motion'
import {
  ArrowRight,
  Check,
  Minus,
  Scale,
  X,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import { api } from '../lib/api'

/* ── Risk level helpers for heatmaps ─────────────────────────────────────── */
function cellTone(score, dark = false) {
  // score 0..100 where higher = MORE bias/risk
  if (score >= 70) {
    return dark
      ? { bg: 'rgba(239,68,68,0.34)', border: 'rgba(239,68,68,0.6)', text: '#FCA5A5', label: 'CRITICAL' }
      : { bg: '#FEE2E2', border: '#FCA5A5', text: '#991B1B', label: 'CRITICAL' }
  }
  if (score >= 45) {
    return dark
      ? { bg: 'rgba(245,158,11,0.28)', border: 'rgba(245,158,11,0.55)', text: '#FCD34D', label: 'HIGH' }
      : { bg: '#FEF3C7', border: '#FCD34D', text: '#92400E', label: 'HIGH' }
  }
  if (score >= 22) {
    return dark
      ? { bg: 'rgba(250,204,21,0.16)', border: 'rgba(250,204,21,0.35)', text: '#FDE68A', label: 'MEDIUM' }
      : { bg: '#FEF9C3', border: '#FDE047', text: '#854D0E', label: 'MEDIUM' }
  }
  return dark
    ? { bg: 'rgba(34,197,94,0.22)', border: 'rgba(34,197,94,0.5)', text: '#86EFAC', label: 'LOW' }
    : { bg: '#DCFCE7', border: '#86EFAC', text: '#166534', label: 'LOW' }
}

/* ── Hero Live Heatmap Card (AuditGPT format + Carbon precision) ─────────── */
const HERO_HEATMAP_ROWS = [
  {
    metric: 'Selection Gap',
    cells: [
      { col: 'COMPAS', val: '-0.227', risk: 82 },
      { col: 'Adult', val: '-0.187', risk: 74 },
      { col: 'Health', val: '-0.165', risk: 64 },
      { col: 'Fixed', val: '-0.020', risk: 8 },
    ],
  },
  {
    metric: 'Equalized Odds',
    cells: [
      { col: 'COMPAS', val: '0.240', risk: 86 },
      { col: 'Adult', val: '0.311', risk: 94 },
      { col: 'Health', val: '0.258', risk: 88 },
      { col: 'Fixed', val: '0.063', risk: 18 },
    ],
  },
  {
    metric: 'Disparate Impact',
    cells: [
      { col: 'COMPAS', val: '0.674', risk: 62 },
      { col: 'Adult', val: '0.151', risk: 96 },
      { col: 'Health', val: '0.515', risk: 78 },
      { col: 'Fixed', val: '0.967', risk: 6 },
    ],
  },
  {
    metric: 'FPR Gap',
    cells: [
      { col: 'COMPAS', val: '-0.240', risk: 84 },
      { col: 'Adult', val: '-0.078', risk: 28 },
      { col: 'Health', val: '-0.022', risk: 10 },
      { col: 'Fixed', val: '+0.045', risk: 14 },
    ],
  },
]

function HeroHeatmapCard() {
  const [hovered, setHovered] = useState(null)

  return (
    <div className="border border-white/[0.12] bg-[#0B0E0C] p-5">
      <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-widest text-[#22C55E]">
            Live Analysis Sample
          </div>
          <div className="mt-1 text-[17px] font-semibold text-white">
            Fairness Anomaly Heatmap
          </div>
          <div className="font-mono text-[11px] text-neutral-500">
            Held-out test splits · Fairlearn == IBM AIF360
          </div>
        </div>
        <span className="rounded-[2px] border border-red-500/40 bg-red-950/60 px-2 py-1 font-mono text-[10px] text-red-400">
          3 / 3 FAIL BASELINE
        </span>
      </div>

      {/* Heatmap Grid */}
      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[320px]">
          <div className="mb-2 grid grid-cols-5 gap-1.5 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
            <div />
            <div className="text-center">COMPAS</div>
            <div className="text-center">Adult</div>
            <div className="text-center">Health</div>
            <div className="text-center text-[#22C55E]">Fixed*</div>
          </div>

          <div className="space-y-1.5">
            {HERO_HEATMAP_ROWS.map((row) => (
              <div key={row.metric} className="grid grid-cols-5 items-center gap-1.5">
                <div className="truncate font-mono text-[10.5px] text-neutral-400">
                  {row.metric}
                </div>
                {row.cells.map((c) => {
                  const tone = cellTone(c.risk, true)
                  return (
                    <div
                      key={c.col}
                      onMouseEnter={() => setHovered({ metric: row.metric, ...c, label: tone.label })}
                      onMouseLeave={() => setHovered(null)}
                      style={{
                        backgroundColor: tone.bg,
                        borderColor: tone.border,
                        color: tone.text,
                      }}
                      className="cursor-default rounded-[2px] border py-2.5 text-center font-mono text-[11px] font-medium transition-transform hover:scale-[1.03]"
                    >
                      {c.val}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Dynamic readout / legend */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3.5 font-mono text-[10px]">
        {hovered ? (
          <span className="text-neutral-200">
            {hovered.col} · {hovered.metric}:{' '}
            <strong className="text-white">{hovered.val}</strong> ({hovered.label})
          </span>
        ) : (
          <span className="text-neutral-500">*COMPAS after ExponentiatedGradient (-0.1% acc)</span>
        )}
        <div className="flex items-center gap-2 text-neutral-500">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-[1px] bg-[#22C55E]/70" /> Low</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-[1px] bg-amber-400/70" /> High</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-[1px] bg-red-500/80" /> Crit</span>
        </div>
      </div>
    </div>
  )
}

/* ── Full Interactive Forensic Heatmap Matrix (Section 02) ───────────────── */
const FULL_HEATMAP = {
  baseline: {
    columns: ['COMPAS', 'Adult Income', 'Healthcare'],
    rows: [
      {
        name: 'Demographic Parity Diff',
        target: '|v| <= 0.10',
        cells: [
          { val: '-0.227', risk: 82, note: 'Unprivileged receives 22.7pp less favorable rate' },
          { val: '-0.187', risk: 74, note: 'Women predicted >50K 18.7pp less than men' },
          { val: '-0.165', risk: 64, note: 'Black patients referred 16.5pp less often' },
        ],
      },
      {
        name: 'Equalized Odds Diff',
        target: '|v| <= 0.10',
        cells: [
          { val: '0.240', risk: 86, note: '24pp worst-case TPR/FPR gap across race' },
          { val: '0.311', risk: 94, note: '31.1pp error gap across sex' },
          { val: '0.258', risk: 88, note: '25.8pp error gap across race' },
        ],
      },
      {
        name: 'Disparate Impact (EEOC)',
        target: 'v >= 0.80',
        cells: [
          { val: '0.674', risk: 62, note: 'Fails four-fifths rule (< 0.80)' },
          { val: '0.151', risk: 96, note: 'Severe four-fifths violation (< 0.80)' },
          { val: '0.515', risk: 78, note: 'Fails four-fifths rule (< 0.80)' },
        ],
      },
      {
        name: 'False Positive Rate Gap',
        target: '|v| <= 0.10',
        cells: [
          { val: '-0.240', risk: 84, note: '24pp uneven false-positive risk gap' },
          { val: '-0.078', risk: 28, note: 'Within 0.10 threshold (watch closely)' },
          { val: '-0.022', risk: 10, note: 'Within 0.10 threshold' },
        ],
      },
      {
        name: 'Max Proxy Leakage (|r|)',
        target: '|r| < 0.15',
        cells: [
          { val: '0.224', risk: 48, note: 'age correlated with race (medium proxy)' },
          { val: '0.382', risk: 76, note: 'marital/relationship leak sex signals' },
          { val: '0.300', risk: 72, note: 'comorbidities correlates with race (high proxy)' },
        ],
      },
      {
        name: 'FairRank Gate Score',
        target: 'score >= 80',
        cells: [
          { val: '0 / 100', risk: 100, note: 'FAIL — all 4 penalties triggered' },
          { val: '20 / 100', risk: 82, note: 'FAIL — 3 penalties triggered' },
          { val: '20 / 100', risk: 82, note: 'FAIL despite 93.7% accuracy' },
        ],
      },
    ],
  },
  mitigated: {
    columns: ['COMPAS (Exp. Grad)', 'Adult (Reweighing)', 'Health (Threshold)'],
    rows: [
      {
        name: 'Demographic Parity Diff',
        target: '|v| <= 0.10',
        cells: [
          { val: '-0.020', risk: 8, note: 'PASS — cut by 91% from -0.227' },
          { val: '-0.071', risk: 24, note: 'PASS — reduced from -0.187' },
          { val: '-0.130', risk: 50, note: 'Improved from -0.165' },
        ],
      },
      {
        name: 'Equalized Odds Diff',
        target: '|v| <= 0.10',
        cells: [
          { val: '0.063', risk: 18, note: 'PASS — down from 0.240' },
          { val: '0.006', risk: 4, note: 'PASS — nearly zero error gap (from 0.311)' },
          { val: '0.170', risk: 60, note: 'Reduced from 0.258' },
        ],
      },
      {
        name: 'Disparate Impact (EEOC)',
        target: 'v >= 0.80',
        cells: [
          { val: '0.967', risk: 6, note: 'PASS — near-parity ratio (from 0.674)' },
          { val: '0.571', risk: 66, note: 'Improved 3.8x from 0.151' },
          { val: '0.573', risk: 64, note: 'Improved from 0.515' },
        ],
      },
      {
        name: 'False Positive Rate Gap',
        target: '|v| <= 0.10',
        cells: [
          { val: '+0.045', risk: 12, note: 'PASS — down from -0.240' },
          { val: '-0.001', risk: 4, note: 'PASS — virtually equal FPR' },
          { val: '-0.015', risk: 8, note: 'PASS — balanced FPR' },
        ],
      },
      {
        name: 'Accuracy Impact (Δ)',
        target: 'minimal loss',
        cells: [
          { val: '-0.1%', risk: 5, note: '66.3% -> 66.2% (virtually free)' },
          { val: '-1.4%', risk: 14, note: '82.1% -> 80.7%' },
          { val: '-1.3%', risk: 14, note: '93.7% -> 92.3%' },
        ],
      },
      {
        name: 'FairRank Gate Score',
        target: 'score >= 80',
        cells: [
          { val: '100 / 100', risk: 0, note: 'PASS — zero penalties triggered' },
          { val: '75 / 100', risk: 26, note: '+55 pts gain from 20/100 baseline' },
          { val: '20 / 100', risk: 72, note: 'All metric gaps narrowed, structural bias remains' },
        ],
      },
    ],
  },
}

/* ── Section 01: Problems ────────────────────────────────────────────────── */
const PROBLEMS = [
  {
    num: '1. Train leakage',
    body: 'Evaluating fairness on training data inflates scores and conceals out-of-sample disparity.',
    pill: 'eval split: train == test',
    offset: 'lg:mt-12',
  },
  {
    num: '2. Blind proxies',
    body: 'Dropping race or gender does nothing when correlated features still encode group membership.',
    pill: 'comorbidities · r = -0.300',
    offset: '',
  },
  {
    num: '3. Accuracy illusion',
    body: 'High overall accuracy hides skewed error rates and EEOC four-fifths violations.',
    pill: 'Acc 93.7% · FairRank 20',
    offset: 'lg:mt-12',
  },
  {
    num: '4. LLM guesswork',
    body: 'Asking an LLM to score fairness yields fluent prose with zero reproducible math.',
    pill: 'reproducibility: none',
    offset: '',
  },
]

/* ── Section 04: Interactive Workflow Stages ─────────────────────────────── */
const STAGES = [
  {
    key: 'measure',
    title: 'Measure',
    desc: 'Splits data 70/30 stratified, then cross-checks Fairlearn MetricFrame against IBM AIF360.',
    tag: 'STAGE 01 · MEASURE',
    metric: 'Fairlearn == AIF360',
    checks: [
      { label: 'Demographic Parity Diff', done: true },
      { label: 'Equalized Odds Diff', done: true },
      { label: 'Disparate Impact (4/5ths)', done: true },
    ],
    statusTitle: 'CROSS-CHECK',
    statusLine1: 'Δ ≤ 0.001 across libraries',
    statusLine2: 'Out-of-sample test set',
  },
  {
    key: 'diagnose',
    title: 'Diagnose',
    desc: 'Runs SHAP LinearExplainer, Pearson r, and mutual information to expose hidden proxy leakage.',
    tag: 'STAGE 02 · DIAGNOSE',
    metric: 'SHAP + MI Scan',
    checks: [
      { label: 'Global |SHAP| ranking', done: true },
      { label: 'Per-group SHAP gap', done: true },
      { label: 'Proxy risk classification', done: true },
    ],
    statusTitle: 'TOP PROXY',
    statusLine1: 'comorbidities r = -0.300',
    statusLine2: 'priors_count r = -0.204',
  },
  {
    key: 'mitigate',
    title: 'Mitigate',
    desc: 'Benchmarks AIF360 Reweighing, ExponentiatedGradient, and ThresholdOptimizer side by side.',
    tag: 'STAGE 03 · MITIGATE',
    metric: '3-Stage Lab',
    checks: [
      { label: 'Pre: AIF360 Reweighing', done: true },
      { label: 'In: Exp. Gradient', done: true },
      { label: 'Post: Threshold Optimizer', done: true },
    ],
    statusTitle: 'BEST RESULT',
    statusLine1: 'COMPAS: 0 → 100 FairRank',
    statusLine2: 'Accuracy Δ: -0.1%',
  },
  {
    key: 'certify',
    title: 'Certify',
    desc: 'Maps every threshold check to EU AI Act Art. 10/13/15 and US EEOC, then exports a PDF.',
    tag: 'STAGE 04 · CERTIFY',
    metric: 'ReportLab PDF',
    checks: [
      { label: 'EU AI Act Art. 10, 13, 15', done: true },
      { label: 'US EEOC 4/5ths doctrine', done: true },
      { label: 'Downloadable PDF trail', done: true },
    ],
    statusTitle: 'EXPORT READY',
    statusLine1: 'application/pdf stream',
    statusLine2: 'Deterministic rule engine',
  },
]

/* ── Section 05: BiasLens vs Existing Tools ──────────────────────────────── */
const VS_TOOLS = [
  {
    criterion: 'Held-out stratified test split',
    llm: 'no',
    scripts: 'partial',
    enterprise: 'yes',
    biaslens: 'yes',
  },
  {
    criterion: 'Dual-library cross-check (Fairlearn + AIF360)',
    llm: 'no',
    scripts: 'no',
    enterprise: 'no',
    biaslens: 'yes',
  },
  {
    criterion: 'SHAP + Mutual Info proxy detection',
    llm: 'no',
    scripts: 'partial',
    enterprise: 'yes',
    biaslens: 'yes',
  },
  {
    criterion: '3-stage debiasing lab with accuracy Δ',
    llm: 'no',
    scripts: 'partial',
    enterprise: 'yes',
    biaslens: 'yes',
  },
  {
    criterion: 'Real flipped test-set counterfactuals',
    llm: 'no',
    scripts: 'no',
    enterprise: 'partial',
    biaslens: 'yes',
  },
  {
    criterion: 'Deterministic EU AI Act & EEOC PDF report',
    llm: 'no',
    scripts: 'no',
    enterprise: 'yes',
    biaslens: 'yes',
  },
  {
    criterion: 'NLP text bias analysis (DistilBERT)',
    llm: 'partial',
    scripts: 'no',
    enterprise: 'partial',
    biaslens: 'yes',
  },
  {
    criterion: 'Free, open-source & runs offline locally',
    llm: 'no',
    scripts: 'yes',
    enterprise: 'no',
    biaslens: 'yes',
  },
]

function CompareMark({ state }) {
  if (state === 'yes') {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-[2px] bg-[#22C55E]/20 text-[#22C55E]">
        <Check size={14} strokeWidth={2.5} />
      </span>
    )
  }
  if (state === 'partial') {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-[2px] bg-amber-500/15 text-amber-400">
        <Minus size={14} strokeWidth={2.5} />
      </span>
    )
  }
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-[2px] bg-red-500/15 text-red-400">
      <X size={14} strokeWidth={2.5} />
    </span>
  )
}

/* ── Section 06: Verified Case Studies ───────────────────────────────────── */
const CASE_STUDIES = {
  compas: {
    id: 'compas',
    name: 'COMPAS',
    subtitle: 'ProPublica Recidivism · 5,278 rows',
    quote:
      'On held-out test records, baseline logistic regression failed every fairness threshold (FairRank 0/100). Fairlearn ExponentiatedGradient reached 100/100 while changing accuracy by just -0.1%.',
    primaryLabel: 'FairRank lift',
    primaryVal: '0→100',
    primarySub: 'ExponentiatedGradient on unseen test split',
    secondaryLabel: 'Demographic parity',
    secondaryVal: '-0.020',
    secondarySub: 'Down from -0.227 baseline',
    tag: 'CRIMINAL JUSTICE',
    bars: [
      { label: 'DPD', before: 22.7, after: 2.0 },
      { label: 'EOD', before: 24.0, after: 6.3 },
      { label: 'FPR', before: 24.0, after: 4.5 },
    ],
  },
  adult: {
    id: 'adult',
    name: 'Adult Income',
    subtitle: 'UCI Census · 45,222 rows',
    quote:
      'Flipping only the sex attribute on unseen test rows changed 1,300 individual predictions. AIF360 Reweighing cut Equalized Odds Difference from 0.311 down to 0.006.',
    primaryLabel: 'Flipped rows',
    primaryVal: '1,300',
    primarySub: 'Individual test decisions changed by sex flip',
    secondaryLabel: 'Equalized odds',
    secondaryVal: '0.006',
    secondarySub: 'Down from 0.311 baseline (Reweighing)',
    tag: 'CENSUS / LENDING',
    bars: [
      { label: 'DPD', before: 18.7, after: 7.1 },
      { label: 'EOD', before: 31.1, after: 0.6 },
      { label: 'FPR', before: 7.8, after: 0.1 },
    ],
  },
  healthcare: {
    id: 'healthcare',
    name: 'Healthcare',
    subtitle: 'Care Allocation Benchmark · 1,000 rows',
    quote:
      'High accuracy does not guarantee fairness: the baseline hit 93.7% accuracy while scoring 20/100 on FairRank. SHAP & mutual information immediately flagged comorbidities (r = -0.300) as a high-risk proxy.',
    primaryLabel: 'Baseline acc.',
    primaryVal: '93.7%',
    primarySub: 'Yet still failed EEOC 4/5ths (DI = 0.515)',
    secondaryLabel: 'Proxy corr (r)',
    secondaryVal: '-0.300',
    secondarySub: 'comorbidities flagged high proxy risk',
    tag: 'HEALTHCARE',
    bars: [
      { label: 'DPD', before: 16.5, after: 12.6 },
      { label: 'EOD', before: 25.8, after: 17.0 },
      { label: 'FPR', before: 2.2, after: 1.5 },
    ],
  },
}

const FEATURE_BAR_DATA = {
  compas: { label: 'COMPAS', vals: [62, 48, 34, 70, 28, 22, 18], gate: 'Before: 0', after: 'After: 100' },
  adult: { label: 'Adult', vals: [74, 52, 60, 41, 14, 18, 25], gate: 'Before: 20', after: 'After: 75' },
  healthcare: { label: 'Health', vals: [55, 68, 49, 32, 44, 29, 38], gate: 'Acc: 93.7%', after: 'DI: 0.515' },
}

export default function Home() {
  const [cases, setCases] = useState([])
  const [activeStage, setActiveStage] = useState(0)
  const [heatmapMode, setHeatmapMode] = useState('baseline')
  const [selectedCell, setSelectedCell] = useState(null)
  const [activeCaseTab, setActiveCaseTab] = useState('compas')
  const [featureTab, setFeatureTab] = useState('compas')
  const reduce = useReducedMotion()

  useEffect(() => {
    let cancelled = false
    api
      .listCases()
      .then((data) => {
        if (!cancelled) setCases(data.cases)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const currentStage = STAGES[activeStage]
  const currentStudy = CASE_STUDIES[activeCaseTab]
  const currentMatrix = FULL_HEATMAP[heatmapMode]
  const featurePreview = FEATURE_BAR_DATA[featureTab]

  return (
    <div className="min-h-screen bg-[#0E110F] text-white">
      <Navbar showAnnouncement />

      {/* ── HERO (Clean Carbon Layout + AuditGPT Heatmap Card & Stats) ── */}
      <section className="carbon-dark-grid relative border-b border-white/[0.08]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 55% 60% at 74% 45%, rgba(34,197,94,0.08), transparent 70%)',
          }}
        />
        <div className="relative z-10 mx-auto grid max-w-[1280px] items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-6">
            <div className="mb-6 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest">
              <span className="rounded-[2px] bg-[#22C55E] px-2 py-0.5 font-semibold text-[#06120B]">
                V2.0
              </span>
              <span className="text-neutral-400">AI Fairness Forensics Engine</span>
            </div>

            <h1 className="text-[44px] font-semibold leading-[1.03] tracking-[-0.035em] text-white sm:text-[58px] lg:text-[62px]">
              Bias doesn’t hide.
              <br />
              It leaves <span className="text-[#22C55E]">traces.</span>
            </h1>

            <p className="mt-6 max-w-lg text-[16px] leading-relaxed text-neutral-400">
              BiasLens audits held-out predictions with Fairlearn and IBM AIF360,
              maps proxy leakage with SHAP heatmaps, benchmarks 3 debiasing stages,
              and exports EU AI Act &amp; EEOC PDFs.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/audit/compas"
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[3px] bg-[#22C55E] px-6 py-3 text-[14px] font-semibold text-[#06120B] transition-colors hover:bg-[#34D399]"
              >
                Run Forensic Audit <ArrowRight size={15} />
              </Link>
              <a
                href="#heatmap"
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[3px] border border-white/20 px-6 py-3 text-[14px] font-medium text-neutral-200 transition-colors hover:border-white/45 hover:text-white"
              >
                Explore Heatmap
              </a>
            </div>

            {/* 4 crisp stats (AuditGPT cadence) */}
            <div className="mt-10 grid grid-cols-2 gap-4 border-t border-white/[0.08] pt-6 sm:grid-cols-4">
              {[
                { val: '51.5k', label: 'Rows Audited' },
                { val: '3', label: 'Benchmarks' },
                { val: '2×', label: 'Cross-Checked' },
                { val: '0', label: 'LLM Shortcuts' },
              ].map((s) => (
                <div key={s.label}>
                  <div className="font-mono text-2xl font-semibold text-white">{s.val}</div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    {s.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroHeatmapCard />
          </div>
        </div>

        {/* Monochrome engine strip */}
        <div className="border-t border-white/[0.08] bg-[#0B0E0C]">
          <div className="mx-auto grid max-w-[1280px] grid-cols-2 divide-x divide-white/[0.08] sm:grid-cols-5">
            {['Fairlearn', 'IBM AIF360', 'SHAP', 'scikit-learn', 'ReportLab'].map((eng) => (
              <div
                key={eng}
                className="flex h-14 items-center justify-center font-mono text-xs font-medium tracking-wider text-neutral-500 transition-colors hover:text-neutral-200"
              >
                {eng}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── [01] THE PROBLEM (Light #F4F4F1) ── */}
      <section className="carbon-light-grid border-b border-[#DCDCD5] py-24 text-[#111512]">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="mb-5 font-mono text-[11px] font-medium text-neutral-500">
            [01] The problem
          </div>
          <div className="grid items-end gap-8 lg:grid-cols-12">
            <h2 className="text-[36px] font-semibold leading-[1.06] tracking-[-0.03em] text-[#0E110F] sm:text-[48px] lg:col-span-7">
              Your model passes accuracy.
              <br />
              Not fairness.
            </h2>
            <p className="text-[15px] leading-relaxed text-neutral-600 lg:col-span-5">
              Most bias checks run on training data, ignore proxy leakage, or ask an
              LLM to guess findings. Disparities slip straight into production decisions.
            </p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROBLEMS.map((item) => (
              <motion.div
                key={item.num}
                initial={reduce ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45 }}
                className={`flex min-h-[205px] flex-col justify-between border border-dashed border-[#C7C7BF] bg-white/80 p-6 ${item.offset}`}
              >
                <div>
                  <h3 className="text-[17px] font-semibold tracking-tight text-[#0E110F]">
                    {item.num}
                  </h3>
                  <p className="mt-2.5 text-[13.5px] leading-relaxed text-neutral-600">
                    {item.body}
                  </p>
                </div>
                <div className="mt-6">
                  <span className="inline-block rounded-[2px] border border-red-200 bg-red-50 px-2.5 py-1 font-mono text-[10.5px] text-red-700">
                    {item.pill}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── [02] INTERACTIVE BIAS HEATMAP MATRIX (White #FFFFFF) ── */}
      <section id="heatmap" className="border-b border-[#E5E5DF] bg-white py-24 text-[#111512]">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="mb-5 font-mono text-[11px] font-medium text-neutral-500">
            [02] Anomaly Heatmap
          </div>
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <h2 className="text-[36px] font-semibold leading-[1.06] tracking-[-0.03em] text-[#0E110F] sm:text-[46px]">
                Metric × Benchmark Risk Heatmap
              </h2>
              <p className="mt-3 text-[15px] text-neutral-600">
                Toggle between unmitigated baseline and post-debiasing results. Click any
                cell to inspect the exact statistical finding.
              </p>
            </div>

            <div className="inline-flex self-start rounded-[3px] border border-[#DCDCD5] bg-[#F4F4F1] p-1 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => { setHeatmapMode('baseline'); setSelectedCell(null) }}
                className={`rounded-[2px] px-4 py-1.5 transition-colors ${
                  heatmapMode === 'baseline'
                    ? 'bg-[#0E110F] font-semibold text-white'
                    : 'text-neutral-600 hover:text-[#0E110F]'
                }`}
              >
                Baseline
              </button>
              <button
                type="button"
                onClick={() => { setHeatmapMode('mitigated'); setSelectedCell(null) }}
                className={`rounded-[2px] px-4 py-1.5 transition-colors ${
                  heatmapMode === 'mitigated'
                    ? 'bg-[#22C55E] font-semibold text-[#06120B]'
                    : 'text-neutral-600 hover:text-[#0E110F]'
                }`}
              >
                After Debiasing
              </button>
            </div>
          </div>

          <div className="mt-10 overflow-x-auto border border-[#DCDCD5] bg-[#FBFBF9] p-5">
            <div className="min-w-[640px]">
              <div className="mb-3 grid grid-cols-12 gap-2 font-mono text-[11px] uppercase tracking-wider text-neutral-500">
                <div className="col-span-4">Fairness Metric</div>
                <div className="col-span-2 text-center">Target</div>
                {currentMatrix.columns.map((col) => (
                  <div key={col} className="col-span-2 text-center font-semibold text-[#0E110F]">
                    {col}
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {currentMatrix.rows.map((row) => (
                  <div key={row.name} className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-4 text-[13.5px] font-medium text-[#0E110F]">
                      {row.name}
                    </div>
                    <div className="col-span-2 text-center font-mono text-[11px] text-neutral-500">
                      {row.target}
                    </div>
                    {row.cells.map((cell, ci) => {
                      const tone = cellTone(cell.risk, false)
                      const isSel =
                        selectedCell?.metric === row.name && selectedCell?.col === currentMatrix.columns[ci]
                      return (
                        <button
                          key={ci}
                          type="button"
                          onClick={() =>
                            setSelectedCell({
                              metric: row.name,
                              col: currentMatrix.columns[ci],
                              val: cell.val,
                              note: cell.note,
                              label: tone.label,
                            })
                          }
                          style={{
                            backgroundColor: tone.bg,
                            borderColor: isSel ? '#0E110F' : tone.border,
                            color: tone.text,
                          }}
                          className={`col-span-2 rounded-[2px] border py-3 text-center font-mono text-[12px] font-semibold transition-all hover:scale-[1.02] ${
                            isSel ? 'ring-1 ring-[#0E110F]' : ''
                          }`}
                        >
                          {cell.val}
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5DF] pt-4 font-mono text-[11px]">
              <div className="text-neutral-700">
                {selectedCell ? (
                  <>
                    <strong className="text-[#0E110F]">
                      {selectedCell.col} · {selectedCell.metric} ({selectedCell.val})
                    </strong>{' '}
                    — {selectedCell.note}
                  </>
                ) : (
                  <span className="text-neutral-500">
                    Click any cell above to inspect the measured evidence.
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[10px] uppercase text-neutral-600">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 border border-[#86EFAC] bg-[#DCFCE7]" /> 0–21 Low</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 border border-[#FDE047] bg-[#FEF9C3]" /> 22–44 Med</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 border border-[#FCD34D] bg-[#FEF3C7]" /> 45–69 High</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 border border-[#FCA5A5] bg-[#FEE2E2]" /> 70+ Critical</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── [03] FEATURES (Light #F4F4F1, 2+3 Drafting Bento) ── */}
      <section id="features" className="carbon-light-grid border-b border-[#DCDCD5] py-24 text-[#111512]">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="mb-5 font-mono text-[11px] font-medium text-neutral-500">
            [03] Capabilities
          </div>
          <div className="grid items-end gap-8 lg:grid-cols-12">
            <h2 className="text-[36px] font-semibold leading-[1.06] tracking-[-0.03em] text-[#0E110F] sm:text-[46px] lg:col-span-7">
              No blind spots across data, models, or text.
            </h2>
            <p className="text-[15px] leading-relaxed text-neutral-600 lg:col-span-5">
              Every module runs real open-source statistical, explainability, and
              fairness libraries with strictly typed API contracts.
            </p>
          </div>

          <div className="mt-12 grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col justify-between border border-[#DCDCD5] bg-white p-6">
              <div className="border border-[#E5E5DF] bg-[#FBFBF9] p-4">
                <div className="mb-4 flex items-center justify-between border-b border-[#EFEFEA] pb-3 font-mono text-[10px]">
                  <div className="flex gap-2">
                    {Object.keys(FEATURE_BAR_DATA).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setFeatureTab(k)}
                        className={`rounded-[2px] px-2 py-0.5 uppercase transition-colors ${
                          featureTab === k
                            ? 'bg-[#0E110F] text-white'
                            : 'text-neutral-500 hover:bg-[#ECECE6]'
                        }`}
                      >
                        {FEATURE_BAR_DATA[k].label}
                      </button>
                    ))}
                  </div>
                  <span className="text-neutral-400">held-out test</span>
                </div>
                <div className="grid items-end gap-4 sm:grid-cols-12">
                  <div className="flex h-24 items-end gap-2 sm:col-span-8">
                    {featurePreview.vals.map((v, idx) => (
                      <div
                        key={idx}
                        className="flex-1 transition-all duration-300"
                        style={{
                          height: `${v}%`,
                          backgroundColor: idx === 3 || idx === 4 ? '#22C55E' : '#D4D4CE',
                        }}
                      />
                    ))}
                  </div>
                  <div className="border border-[#E2E2DC] bg-white p-3 font-mono text-[10px] sm:col-span-4">
                    <div className="text-neutral-500">AUDIT GATE</div>
                    <div className="mt-1.5 text-red-600">{featurePreview.gate}</div>
                    <div className="mt-0.5 font-semibold text-[#16A34A]">{featurePreview.after}</div>
                  </div>
                </div>
              </div>
              <div className="mt-5">
                <h3 className="text-[18px] font-semibold text-[#0E110F]">Dual-library fairness engine</h3>
                <p className="mt-1 text-[13.5px] text-neutral-600">
                  Cross-checks Fairlearn MetricFrame against IBM AIF360 across DPD, DI, EOD, and FPR gap.
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between border border-[#DCDCD5] bg-white p-6">
              <div className="flex min-h-[154px] flex-wrap items-center justify-between gap-4 border border-[#E5E5DF] bg-[#FBFBF9] p-6">
                <div className="font-mono text-xs text-neutral-500">
                  <div className="text-[10px] uppercase">Disparate Impact</div>
                  <div className="mt-1 text-2xl font-semibold text-[#0E110F]">0.674</div>
                  <div className="text-[10px] text-red-600">EEOC &lt; 0.80 FAIL</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-px w-8 border-t border-dashed border-neutral-400" />
                  <span className="rounded-full border border-[#22C55E] bg-[#ECFDF3] p-2 text-[#16A34A]">
                    <Scale size={14} />
                  </span>
                  <span className="h-px w-8 border-t border-dashed border-neutral-400" />
                </div>
                <div className="border border-[#E2E2DC] bg-white p-3.5 font-mono text-[11px]">
                  <div className="text-[10px] uppercase text-neutral-500">EU AI Act Report</div>
                  <div className="mt-1 font-semibold text-[#0E110F]">Art. 10 / 13 / 15</div>
                  <div className="mt-1 text-[10px] text-[#16A34A]">ReportLab PDF ready</div>
                </div>
              </div>
              <div className="mt-5">
                <h3 className="text-[18px] font-semibold text-[#0E110F]">Audit-ready compliance PDF</h3>
                <p className="mt-1 text-[13.5px] text-neutral-600">
                  Deterministic Jinja2 rule checks exported as a downloadable PDF — zero LLM hallucinations.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="border border-[#DCDCD5] bg-white p-6">
              <div className="grid grid-cols-10 gap-1.5 border border-[#EFEFEA] bg-[#FBFBF9] p-3">
                {Array.from({ length: 30 }).map((_, i) => (
                  <span key={i} className={`h-2.5 ${i >= 21 ? 'bg-[#22C55E]' : 'bg-[#DCDCD5]'}`} />
                ))}
              </div>
              <h3 className="mt-5 text-[16px] font-semibold text-[#0E110F]">70 / 30 stratified split</h3>
              <p className="mt-1 text-[13px] text-neutral-600">Out-of-sample evaluation balanced across both label and group.</p>
            </div>
            <div className="border border-[#DCDCD5] bg-white p-6">
              <div className="border border-[#EFEFEA] bg-[#FBFBF9] p-3 font-mono text-[11px]">
                <div className="text-neutral-400"># Upload gate</div>
                <div className="mt-1.5 text-[#0E110F]">POST /audit/upload</div>
                <div className="mt-1 text-[10px] text-[#16A34A]">schema preview + PASS/FAIL</div>
              </div>
              <h3 className="mt-5 text-[16px] font-semibold text-[#0E110F]">2-step CSV upload gate</h3>
              <p className="mt-1 text-[13px] text-neutral-600">Inspect detected columns and run the full pipeline on any dataset.</p>
            </div>
            <div className="border border-[#DCDCD5] bg-white p-6">
              <div className="border border-[#EFEFEA] bg-[#FBFBF9] p-3 font-mono text-[11px]">
                <div className="text-neutral-400"># Text bias NLP</div>
                <div className="mt-1.5 text-[#0E110F]">d4data/bias-detection</div>
                <div className="mt-1 text-[10px] text-[#16A34A]">leave-one-out attribution</div>
              </div>
              <h3 className="mt-5 text-[16px] font-semibold text-[#0E110F]">NLP text bias detection</h3>
              <p className="mt-1 text-[13px] text-neutral-600">Flags exclusionary language with token-level attribution and rewrites.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── [04] HOW IT WORKS (White #FFFFFF) ── */}
      <section id="how-it-works" className="border-b border-[#E5E5DF] bg-white py-24 text-[#111512]">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="mb-5 font-mono text-[11px] font-medium text-neutral-500">
            [04] How it works
          </div>
          <h2 className="text-[36px] font-semibold leading-[1.06] tracking-[-0.03em] text-[#0E110F] sm:text-[46px]">
            Four stages from raw CSV to certified audit
          </h2>

          <div className="mt-12 grid gap-8 lg:grid-cols-12">
            <div className="divide-y divide-[#E5E5DF] border border-[#E5E5DF] bg-[#FBFBF9] lg:col-span-5">
              {STAGES.map((stage, idx) => {
                const active = activeStage === idx
                return (
                  <button
                    key={stage.key}
                    type="button"
                    onClick={() => setActiveStage(idx)}
                    className={`relative w-full p-5 text-left transition-colors ${
                      active ? 'bg-[#ECFDF3]' : 'hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-[16px] font-semibold ${active ? 'text-[#15803D]' : 'text-[#0E110F]'}`}>
                        {stage.title}
                      </span>
                      <span className="font-mono text-[10px] text-neutral-500">0{idx + 1}</span>
                    </div>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-600">{stage.desc}</p>
                    {active && (
                      <motion.div
                        layoutId="stageBar"
                        className="absolute bottom-0 left-0 h-[2px] w-full bg-[#22C55E]"
                      />
                    )}
                  </button>
                )
              })}
            </div>

            <div className="flex min-h-[320px] flex-col justify-between border border-[#E5E5DF] bg-[#FBFBF9] p-6 lg:col-span-7">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-neutral-500">
                <span>{currentStage.tag}</span>
                <span className="text-[#16A34A]">{currentStage.metric}</span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStage.key}
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? {} : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.22 }}
                  className="carbon-dot-grid-light my-4 grid flex-1 items-center gap-4 border border-[#E5E5DF] bg-white p-6 sm:grid-cols-2"
                >
                  <div className="border border-[#E5E5DF] bg-[#FBFBF9] p-4">
                    <div className="mb-3 font-mono text-[10px] uppercase text-neutral-400">Pipeline checks</div>
                    <ul className="space-y-2 text-[12.5px] font-medium text-[#0E110F]">
                      {currentStage.checks.map((c) => (
                        <li key={c.label} className="flex items-center gap-2">
                          <span className="flex h-4 w-4 items-center justify-center rounded-[2px] bg-[#22C55E] text-[#06120B]">
                            <Check size={11} strokeWidth={3} />
                          </span>
                          <span>{c.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="border border-[#22C55E]/50 bg-[#0E110F] p-5 font-mono text-white">
                    <div className="text-[10px] uppercase tracking-wider text-[#22C55E]">
                      {currentStage.statusTitle}
                    </div>
                    <div className="mt-2 text-sm font-semibold">{currentStage.statusLine1}</div>
                    <div className="mt-1 text-xs text-neutral-400">{currentStage.statusLine2}</div>
                  </div>
                </motion.div>
              </AnimatePresence>

              <div className="flex items-center justify-between font-mono text-[11px] text-neutral-500">
                <span>Deterministic Python pipeline</span>
                <Link to="/audit/compas" className="inline-flex items-center gap-1 font-semibold text-[#15803D] hover:underline">
                  Inspect live output <ArrowRight size={12} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── [05] BIASLENS VS. EXISTING TOOLS (Dark #0E110F) ── */}
      <section id="compare" className="carbon-dark-grid border-b border-white/[0.08] py-24">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="mb-5 font-mono text-[11px] text-neutral-500">
            [05] BiasLens vs. existing tools
          </div>
          <div className="grid items-end gap-8 lg:grid-cols-12">
            <h2 className="text-[36px] font-semibold leading-[1.06] tracking-[-0.03em] text-white sm:text-[46px] lg:col-span-7">
              How BiasLens stands apart
            </h2>
            <p className="text-[15px] leading-relaxed text-neutral-400 lg:col-span-5">
              Compared honestly against LLM prompt wrappers, standalone notebook scripts,
              and closed enterprise governance suites.
            </p>
          </div>

          <div className="mt-12 overflow-x-auto border border-white/[0.12] bg-[#111613]">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-white/[0.1] bg-[#141916] font-mono text-[10.5px] uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4 text-neutral-400">Capability</th>
                  <th className="px-4 py-4 text-center text-neutral-500">LLM Wrappers</th>
                  <th className="px-4 py-4 text-center text-neutral-500">Notebook Scripts</th>
                  <th className="px-4 py-4 text-center text-neutral-500">Enterprise Suites</th>
                  <th className="bg-[#0E2417] px-5 py-4 text-center text-[#22C55E]">BiasLens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {VS_TOOLS.map((row) => (
                  <tr key={row.criterion} className="transition-colors hover:bg-white/[0.02]">
                    <td className="px-6 py-4 font-medium text-neutral-200">{row.criterion}</td>
                    <td className="px-4 py-4 text-center"><CompareMark state={row.llm} /></td>
                    <td className="px-4 py-4 text-center"><CompareMark state={row.scripts} /></td>
                    <td className="px-4 py-4 text-center"><CompareMark state={row.enterprise} /></td>
                    <td className="bg-[#0E2417]/60 px-5 py-4 text-center"><CompareMark state={row.biaslens} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap gap-5 font-mono text-[10.5px] text-neutral-500">
            <span className="inline-flex items-center gap-1.5"><CompareMark state="yes" /> Built-in &amp; verified</span>
            <span className="inline-flex items-center gap-1.5"><CompareMark state="partial" /> Partial / manual setup</span>
            <span className="inline-flex items-center gap-1.5"><CompareMark state="no" /> Missing or unavailable</span>
          </div>
        </div>
      </section>

      {/* ── [06] REAL CASE STUDIES (Light #F4F4F1) ── */}
      <section className="carbon-light-grid border-b border-[#DCDCD5] py-24 text-[#111512]">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="mb-4 text-center font-mono text-[11px] text-neutral-500">
            [06] Real Case Studies
          </div>
          <h2 className="text-center text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#0E110F] sm:text-[44px]">
            Audited on real documented datasets
          </h2>

          <AnimatePresence mode="wait">
            <motion.div
              key={currentStudy.id}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? {} : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="mt-12 grid overflow-hidden border border-[#DCDCD5] lg:grid-cols-12"
            >
              <div className="flex flex-col justify-between bg-white p-8 lg:col-span-5">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-neutral-500">
                    {currentStudy.tag}
                  </div>
                  <div className="mt-1 font-mono text-xs text-neutral-500">{currentStudy.subtitle}</div>
                  <p className="mt-6 text-[18px] leading-snug tracking-tight text-[#0E110F]">
                    “{currentStudy.quote}”
                  </p>
                </div>
                <div className="mt-8">
                  <Link
                    to={`/audit/${currentStudy.id}`}
                    className="inline-flex items-center gap-2 rounded-[2px] border border-[#0E110F] bg-white px-4 py-2 text-xs font-semibold text-[#0E110F] transition-colors hover:bg-[#0E110F] hover:text-white"
                  >
                    Read Full Audit <ArrowRight size={13} />
                  </Link>
                </div>
              </div>

              <div className="flex flex-col justify-between bg-[#181C19] p-8 text-white lg:col-span-4">
                <div className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                  Gap reduction (%)
                </div>
                <div className="my-6 space-y-5">
                  {currentStudy.bars.map((b) => (
                    <div key={b.label} className="space-y-1.5 font-mono text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-neutral-300">{b.label}</span>
                        <span>
                          <span className="text-red-400">{b.before}%</span>
                          <span className="mx-1.5 text-neutral-600">→</span>
                          <span className="text-[#22C55E]">{b.after}%</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-white/10">
                        <div className="h-full bg-red-400/75" style={{ width: `${Math.min(100, b.before * 2.5)}%` }} />
                      </div>
                      <div className="h-1.5 w-full bg-white/10">
                        <div className="h-full bg-[#22C55E]" style={{ width: `${Math.min(100, b.after * 2.5)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="font-mono text-[10px] text-neutral-500">
                  Measured out-of-sample · Fairlearn + AIF360
                </div>
              </div>

              <div className="flex flex-col justify-between border-t border-white/10 bg-[#0E110F] p-8 text-white lg:col-span-3 lg:border-l lg:border-t-0">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                    {currentStudy.primaryLabel}
                  </div>
                  <div className="mt-2 text-5xl font-semibold tracking-tight text-[#22C55E]">
                    {currentStudy.primaryVal}
                  </div>
                  <div className="mt-1.5 text-xs text-neutral-400">{currentStudy.primarySub}</div>
                </div>
                <div className="mt-8 border-t border-white/10 pt-5">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                    {currentStudy.secondaryLabel}
                  </div>
                  <div className="mt-1 text-3xl font-semibold tracking-tight text-white">
                    {currentStudy.secondaryVal}
                  </div>
                  <div className="mt-1 text-xs text-neutral-400">{currentStudy.secondarySub}</div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="mt-4 grid grid-cols-3 divide-x divide-[#DCDCD5] border border-[#DCDCD5] bg-white">
            {Object.values(CASE_STUDIES).map((s) => {
              const active = activeCaseTab === s.id
              const live = cases.find((c) => c.id === s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveCaseTab(s.id)}
                  className={`relative py-4 font-mono text-xs font-semibold uppercase tracking-wider transition-colors ${
                    active ? 'bg-[#ECFDF3] text-[#0E110F]' : 'text-neutral-500 hover:text-[#0E110F]'
                  }`}
                >
                  {active && <span className="absolute left-0 top-0 h-[2px] w-full bg-[#22C55E]" />}
                  <span>{s.name}</span>
                  {live && (
                    <span className="ml-2 hidden text-[10px] text-neutral-400 sm:inline">
                      FR {live.fairrank_score}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* ── FINAL CTA & FOOTER ── */}
      <section className="relative bg-[#0E110F] py-24">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 50% 60% at 50% 0%, rgba(34,197,94,0.1), transparent 70%)',
          }}
        />
        <div className="relative z-10 mx-auto max-w-2xl px-6 text-center">
          <h2 className="text-[38px] font-semibold leading-[1.06] tracking-[-0.03em] text-white sm:text-[52px]">
            The fastest path to accountable AI
          </h2>
          <p className="mt-4 text-[15px] text-neutral-400">
            Free, open-source, and reproducible. Audit a benchmark case or upload your
            own CSV before deployment.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to="/audit/compas"
              className="rounded-[3px] bg-[#22C55E] px-6 py-3 text-[14px] font-semibold text-[#06120B] transition-colors hover:bg-[#34D399]"
            >
              Run Audit
            </Link>
            <Link
              to="/upload"
              className="rounded-[3px] border border-white/20 px-6 py-3 text-[14px] font-medium text-neutral-200 transition-colors hover:border-white/50 hover:text-white"
            >
              Upload CSV
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[0.1] bg-[#0B0E0C] pt-14">
        <div className="mx-auto grid max-w-[1280px] gap-10 px-6 pb-12 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2 text-lg font-bold text-white">
              <span className="h-2.5 w-2.5 rounded-[1px] bg-[#22C55E]" />
              BiasLens
            </div>
            <p className="mt-3 max-w-xs text-[13px] text-neutral-400">
              Deterministic AI bias auditing, debiasing, and compliance reporting built on
              open-source fairness libraries.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-neutral-500">Product</div>
            <ul className="mt-3 space-y-2 text-[13px] text-neutral-400">
              <li><a href="#heatmap" className="hover:text-white">Heatmap</a></li>
              <li><a href="#features" className="hover:text-white">Features</a></li>
              <li><a href="#compare" className="hover:text-white">vs. Existing Tools</a></li>
              <li><Link to="/upload" className="hover:text-white">CSV Gate</Link></li>
            </ul>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-neutral-500">Case Audits</div>
            <ul className="mt-3 space-y-2 text-[13px] text-neutral-400">
              <li><Link to="/audit/compas" className="hover:text-white">COMPAS Recidivism</Link></li>
              <li><Link to="/audit/adult" className="hover:text-white">Adult Income</Link></li>
              <li><Link to="/audit/healthcare" className="hover:text-white">Healthcare Allocation</Link></li>
              <li><Link to="/text" className="hover:text-white">Text Bias NLP</Link></li>
            </ul>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-neutral-500">Engines</div>
            <ul className="mt-3 space-y-2 text-[13px] text-neutral-400">
              <li>Fairlearn</li>
              <li>IBM AIF360</li>
              <li>SHAP + SciPy</li>
              <li>ReportLab PDF</li>
            </ul>
          </div>
        </div>
        <div className="carbon-dot-grid h-12 border-t border-white/[0.06] opacity-45" />
        <div className="border-t border-white/[0.08] py-5">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-6 font-mono text-[11px] text-neutral-500">
            <span>© 2026 BiasLens · MIT Licensed</span>
            <span>Real libraries. Zero LLM shortcuts.</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
