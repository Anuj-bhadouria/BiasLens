import { motion } from 'framer-motion'

export function scoreColor(score) {
  if (score >= 80) return '#22C55E'
  if (score >= 50) return '#F59E0B'
  return '#EF4444'
}

export default function FairRankGauge({ score, label, gateVerdict, size = 'lg' }) {
  const color = scoreColor(score)
  const r = size === 'sm' ? 62 : 86
  const w = size === 'sm' ? 168 : 228
  const h = size === 'sm' ? 98 : 132
  const cx = w / 2
  const cy = h - 18
  const circumference = Math.PI * r
  const offset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference

  return (
    <div className="flex flex-col items-center">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth={size === 'sm' ? 8 : 10}
        />
        <motion.path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={color}
          strokeWidth={size === 'sm' ? 8 : 10}
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
        <text
          x={cx}
          y={cy - (size === 'sm' ? 12 : 18)}
          textAnchor="middle"
          style={{
            fontFamily: 'Inter, sans-serif',
            fontWeight: 700,
            fontSize: size === 'sm' ? 36 : 52,
            fill: color,
            letterSpacing: -2,
          }}
        >
          {score}
        </text>
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          style={{
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 10,
            fill: '#737373',
            letterSpacing: 1.8,
          }}
        >
          FAIRRANK / 100
        </text>
      </svg>
      <div className="mt-2 flex items-center gap-2">
        {label && (
          <span
            className="rounded-[2px] border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider"
            style={{
              color,
              borderColor: `${color}55`,
              backgroundColor: `${color}15`,
            }}
          >
            {label}
          </span>
        )}
        {gateVerdict && (
          <span
            className={`rounded-[2px] border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
              gateVerdict === 'PASS'
                ? 'border-[#22C55E]/50 bg-[#0E2417] text-[#22C55E]'
                : 'border-red-500/40 bg-red-950/60 text-red-400'
            }`}
          >
            Gate: {gateVerdict}
          </span>
        )}
      </div>
    </div>
  )
}
