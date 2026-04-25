// filepath: frontend/src/components/Sidebar.tsx
// Left rail navigation with fully functional views — collapses to bottom tab bar on mobile
import type { View } from "../App";

interface Props {
  activeView: View;
  onNavigate: (v: View) => void;
}

const NAV_ITEMS: { id: View; label: string; icon: React.ReactNode }[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="nav-icon">
        <rect x="3" y="3" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <rect x="13" y="3" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <rect x="3" y="13" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <rect x="13" y="13" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    ),
  },
  {
    id: "livefeed",
    label: "Live Feed",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="nav-icon">
        <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.6" />
        <path d="M6.3 6.3a8 8 0 000 11.4M17.7 6.3a8 8 0 010 11.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M3.5 3.5a14 14 0 000 17M20.5 3.5a14 14 0 010 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: "modelinfo",
    label: "Model Info",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="nav-icon">
        <path d="M12 2L2 7l10 5 10-5-10-5z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M2 17l10 5 10-5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M2 12l10 5 10-5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: "settings",
    label: "Settings",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="nav-icon">
        <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.6" />
        <path d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"
          stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
  },
];

export default function Sidebar({ activeView, onNavigate }: Props) {
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <svg viewBox="0 0 32 32" fill="none" className="brand-logo">
            <path d="M16 2L3 8v10c0 7 5.5 13.5 13 15 7.5-1.5 13-8 13-15V8L16 2z"
              fill="rgba(0,255,200,0.1)" stroke="#00ffc8" strokeWidth="1.5" />
            <circle cx="16" cy="16" r="4" fill="#00ffc8" />
          </svg>
          <span className="brand-name">CacheGuard</span>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activeView === item.id ? "nav-item--active" : ""}`}
              onClick={() => onNavigate(item.id)}
              type="button"
              aria-current={activeView === item.id ? "page" : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <p className="sidebar-version">v2.1.0</p>
          <p className="sidebar-copy">LSTM Cache Guard</p>
        </div>
      </aside>

      {/* Mobile bottom tab bar */}
      <nav className="bottom-tabs" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            className={`tab-item ${activeView === item.id ? "tab-item--active" : ""}`}
            onClick={() => onNavigate(item.id)}
            type="button"
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
