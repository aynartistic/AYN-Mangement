import { useState } from 'react';
import logo from "../assets/icon.png"
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  CreditCard,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Percent,
  Receipt,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { useTheme } from '../context/ThemeContext';
import { BrandMark } from './BrandMark';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/employees', label: 'Employees', icon: Users },
  { to: '/projects', label: 'Sales & Projects', icon: Briefcase },
  { to: '/payments', label: 'Payments', icon: CreditCard },
  { to: '/commissions', label: 'Commissions', icon: Percent },
  { to: '/expenses', label: 'Expenses', icon: Receipt },
  { to: '/financial-overview', label: 'Financial Overview', icon: Landmark },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/statements', label: 'Employee Statements', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES = {
  '/': 'Business Overview',
  '/employees': 'Employees',
  '/projects': 'Sales & Projects',
  '/payments': 'Payment Management',
  '/commissions': 'Commission Management',
  '/expenses': 'Expense Management',
  '/financial-overview': 'Financial Overview',
  '/reports': 'Reports & Analytics',
  '/statements': 'Employee Statements',
  '/settings': 'Settings',
};

export function Layout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const { settings, dataLoading } = useBusinessData();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();

  const currentTitle = location.pathname.startsWith('/employees/')
    ? 'Employee Profile'
    : ROUTE_TITLES[location.pathname] || 'Dashboard';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#222222] dark:bg-[#141612] text-white border-r border-transparent dark:border-[#2c3027]">
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark logoUrl={settings.companyLogoUrl} companyName={settings.companyName} size={34} />
          <span className="font-display font-bold text-base tracking-tight text-white truncate">
            {settings.companyName || 'AYN Studios'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-neutral-400 hover:text-white cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#b7f000] text-[#222222] font-semibold'
                    : 'text-neutral-300 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 shrink-0 space-y-2">
        <div className="text-xs text-neutral-400 truncate" title={user?.email || ''}>
          {user?.email || 'Admin'}
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-white/8 text-neutral-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f3f4f0] dark:bg-[#0f110d] text-[#222222] dark:text-[#f3f4f0] flex transition-colors">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-50">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col overflow-x-hidden">
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#181a15]/95 backdrop-blur border-b border-[#e4e5df] dark:border-[#2c3027] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-[#222222] dark:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] cursor-pointer shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-neutral-500 dark:text-neutral-400 hidden sm:inline whitespace-nowrap">
                {settings.companyName || 'AYN Studios'}
              </span>
              <span className="text-neutral-300 dark:text-neutral-600 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-[#222222] dark:text-[#f3f4f0] text-base sm:text-lg truncate">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular-nums whitespace-nowrap">
              Base: {settings.defaultCurrency} ·{' '}
              {settings.commissionCalculationMethod === 'project_value'
                ? 'Project Value Comm.'
                : 'Payment Received Comm.'}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#222222] dark:text-[#f3f4f0] bg-[#f3f4f0] dark:bg-[#22251e] border border-[#e4e5df] dark:border-[#2c3027] hover:bg-neutral-200 dark:hover:bg-[#2c3027] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#b7f000]" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#222222] dark:text-[#f3f4f0] bg-[#f3f4f0] dark:bg-[#22251e] hover:bg-neutral-200 dark:hover:bg-[#2c3027] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-3 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {dataLoading ? (
            <div className="space-y-6 animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl"
                  />
                ))}
              </div>
              <div className="h-80 bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-xl" />
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
