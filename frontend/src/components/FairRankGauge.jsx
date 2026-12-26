import { motion } from 'framer-motion'

export function scoreColor(score) {
  if (score >= 80) return '#4ade80'
  if (score >= 50) return '#fbbf24'
  return '#f87171'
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
          stroke="rgba(255,255,255,0.07)"
          strokeWidth={size === 'sm' ? 8 : 11}
          strokeLinecap="round"
        />
        <motion.path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={color}
          strokeWidth={size === 'sm' ? 8 : 11}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
        />
        <text
          x={cx}
          y={cy - (size === 'sm' ? 12 : 18)}
          textAnchor="middle"
          style={{
            fontFamily: 'Manrope, sans-serif',
            fontWeight: 800,
            fontSize: size === 'sm' ? 36 : 52,
            fill: color,
          }}
        >
          {score}
        </text>
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          style={{
            fontFamily: 'Space Grotesk, monospace',
            fontSize: 10,
            fill: '#737373',
            letterSpacing: 2,
          }}
        >
          FAIRRANK / 100
        </text>
      </svg>
      <div className="mt-2 flex items-center gap-2">
        {label && (
          <span
            className="rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider"
            style={{
              color,
              borderColor: `${color}44`,
              backgroundColor: `${color}14`,
            }}
          >
            {label}
          </span>
        )}
        {gateVerdict && (
          <span
            className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider ${
              gateVerdict === 'PASS'
                ? 'border-emerald-700/60 bg-emerald-950/60 text-emerald-400'
                : 'border-red-800/60 bg-red-950/60 text-red-400'
            }`}
          >
            Gate: {gateVerdict}
          </span>
        )}
      </div>
    </div>
  )
}
