import { Link, useLocation } from 'react-router-dom'
import { Shield } from 'lucide-react'

export default function Navbar({ status = null }) {
  const { pathname } = useLocation()
  const isHome = pathname === '/'

  const navItems = [
    { to: isHome ? '#benchmarks' : '/#benchmarks', label: 'Cases', anchor: isHome },
    { to: isHome ? '#why-different' : '/#why-different', label: 'Why BiasLens', anchor: isHome },
    { to: '/upload', label: 'Upload CSV', anchor: false },
    { to: '/text', label: 'Text Bias', anchor: false },
  ]

  return (
    <header className="sticky top-0 z-50 h-[72px] border-b border-white/[0.08] bg-[#0A0A0A]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7B00FF] text-white shadow-[0_0_24px_rgba(123,0,255,0.45)]">
            <Shield size={18} strokeWidth={2.2} />
          </span>
          <span className="font-display text-xl font-extrabold tracking-tight text-white">
            Bias<span className="text-[#EDE8FF]">Lens</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          {navItems.map((item) => {
            const active =
              !item.anchor &&
              (pathname === item.to || (item.to === '/upload' && pathname === '/upload'))
            if (item.anchor) {
              return (
                <a
                  key={item.label}
                  href={item.to}
                  className="whitespace-nowrap text-sm font-medium text-neutral-400 transition-colors hover:text-white"
                >
                  {item.label}
                </a>
              )
            }
            return (
              <Link
                key={item.label}
                to={item.to}
                className={`whitespace-nowrap text-sm font-medium transition-colors ${
                  active ? 'text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-3">
          {status !== null && (
            <span
              className={`hidden items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider sm:inline-flex ${
                status
                  ? 'border-emerald-700/60 bg-emerald-950/50 text-emerald-400'
                  : 'border-red-900 bg-red-950/60 text-red-400'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status ? 'bg-emerald-400' : 'bg-red-400'
                }`}
              />
              {status ? 'API Live' : 'API Offline'}
            </span>
          )}
          <Link
            to="/audit/compas"
            className="whitespace-nowrap rounded-full bg-[#7B00FF] px-5 py-2.5 text-xs font-semibold text-white transition-all hover:bg-[#910BE1] active:scale-[0.98]"
          >
            Run Audit
          </Link>
        </div>
      </div>
    </header>
  )
}
