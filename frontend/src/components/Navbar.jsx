import { Link, useLocation } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

function BiasLensHexLogo() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2L20.5 7V17L12 22L3.5 17V7L12 2Z"
        stroke="#FFFFFF"
        strokeWidth="1.8"
      />
      <path d="M12 6.5L16.5 9.2V14.8L12 17.5L7.5 14.8V9.2L12 6.5Z" fill="#22C55E" />
    </svg>
  )
}

export default function Navbar({ showAnnouncement = false }) {
  const { pathname } = useLocation()
  const isHome = pathname === '/'

  const navItems = [
    { to: isHome ? '#heatmap' : '/#heatmap', label: 'Heatmap', anchor: isHome },
    { to: isHome ? '#features' : '/#features', label: 'Features', anchor: isHome },
    { to: isHome ? '#how-it-works' : '/#how-it-works', label: 'How it works', anchor: isHome },
    { to: isHome ? '#compare' : '/#compare', label: 'vs. Tools', anchor: isHome },
    { to: '/upload', label: 'Upload CSV', anchor: false },
    { to: '/text', label: 'Text Bias', anchor: false },
  ]

  return (
    <div className="sticky top-0 z-50">
      {showAnnouncement && (
        <Link
          to="/upload"
          className="flex h-8 w-full items-center justify-center gap-1.5 bg-[#22C55E] px-4 text-xs font-semibold text-[#06120B] transition-colors hover:bg-[#34D399]"
        >
          <span>Deterministic fairness auditing for every ML pipeline</span>
          <ArrowRight size={13} />
        </Link>
      )}
      <header className="h-16 border-b border-white/[0.1] bg-[#0E110F]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap">
            <BiasLensHexLogo />
            <span className="text-[17px] font-bold tracking-tight text-white">
              BiasLens
            </span>
          </Link>

          <nav className="hidden items-center gap-7 md:flex">
            {navItems.map((item) => {
              const active = !item.anchor && pathname === item.to
              if (item.anchor) {
                return (
                  <a
                    key={item.label}
                    href={item.to}
                    className="whitespace-nowrap text-[13px] font-medium text-neutral-400 transition-colors hover:text-white"
                  >
                    {item.label}
                  </a>
                )
              }
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`whitespace-nowrap text-[13px] font-medium transition-colors ${
                    active ? 'text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <Link
            to="/audit/compas"
            className="whitespace-nowrap rounded-[3px] bg-white px-4 py-2 text-[13px] font-semibold text-[#0E110F] transition-colors hover:bg-[#22C55E]"
          >
            Run Audit
          </Link>
        </div>
      </header>
    </div>
  )
}
